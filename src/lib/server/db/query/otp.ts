import { isEmail, isPhone, otpValueGen } from "$lib/utils/security";
import {
  type OTP,
  type UserModel,
  type UUID,
  type VerificationToken,
} from "$lib/types/models";
import { greaterThanModelSearch } from "$lib/server/utils/tools";
import {
  compareHash,
  OPT_EXPIRE_IN_MINUTES,
  toHash,
} from "$lib/server/utils/security";
import { RedisCache } from "$lib/server/cache/redis";
import { UserQuery } from "$lib/server/db/query";
import { OtpTable, VerificationTokenTable } from "../schema";
import { ModelQuery } from "./model-query";
import { SystemEmail } from "$lib/server/email";

export class VerificationTokenQuery extends ModelQuery<VerificationToken> {
  public constructor() {
    super(VerificationTokenTable);
  }

  public async createToken(user: UserModel, context?: string): Promise<string> {
    const created = await this.createOne({
      valid: true,
      userId: user.uid,
      context,
    });

    if (!created || !created.token) {
      throw new Error("Failed to generate token");
    }
    return created.token;
  }

  public async validToken(token: string): Promise<boolean> {
    const found = await this.find({
      token,
      created_at: OtpQuery.createdAtSearch(15),
      valid: true,
    });
    return !!found.length;
  }
}

const CODE_TRIES = 5;

export class OtpQuery extends ModelQuery<OTP> {
  private readonly uq: UserQuery;
  constructor() {
    super(OtpTable);
    this.uq = new UserQuery();
  }

  private templateObject(passcode: string) {
    return { passcode, expire: OPT_EXPIRE_IN_MINUTES };
  }

  public isValueIdentity(value: string) {
    return isPhone(value) || isEmail(value);
  }

  private sendEmail(email: string, otp: string) {
    return SystemEmail.send(email, {
      templateName: "otp",
      data: this.templateObject(otp),
    });
  }

  public static createdAtSearch(time = OPT_EXPIRE_IN_MINUTES) {
    return greaterThanModelSearch(time);
  }

  public async validateOTP(values: Partial<OTP>) {
    if (!values.identifier || !this.isValueIdentity(values.identifier)) {
      throw new Error("Invalid identity Provided");
    }
    await this.invalidateAllOtp(values.identifier);
  }

  public async findOtpByUsernameIdentifier(
    identifier: string,
  ): Promise<Partial<Record<keyof OTP, any>>> {
    if (this.isValueIdentity(identifier)) {
      return {
        identifier,
        active: true,
        created_at: OtpQuery.createdAtSearch(),
      };
    }

    const user = await this.uq.findOne({ username: identifier });
    if (!user) {
      throw new Error("User is not found");
    }

    const search: string[] = [];
    if (user.email) {
      search.push(user.email);
    }

    if (user.phone) {
      search.push(user.phone);
    }
    if (!search.length) {
      throw new Error("User has not valid contact details");
    }
    // or(...search.map(m => eq(OtpTable.identifier, m ))
    return {
      identifier: search,
      active: true,
      created_at: OtpQuery.createdAtSearch(),
    };
  }

  public async invalidateAllOtpByIdentity(uid: UUID) {
    return this.update({ active: false }, { uid });
  }

  public async invalidateAllOtpByUserIdentity(userId: UUID) {
    return this.update({ active: false }, { userId, active: true });
  }

  public async invalidateAllOtp(identifier: string) {
    return this.update({ active: false }, { identifier, active: true });
  }

  /** Emails a new code. Only its hash is stored, and earlier codes end. */
  public async loginOtp(user: UserModel) {
    if (!user.email || !user.uid) {
      throw new Error("User is not valid");
    }
    await this.invalidateAllOtpByUserIdentity(user.uid);
    const code = otpValueGen();
    await this.insert({
      identifier: user.email,
      userId: user.uid,
      otp: await toHash(code),
    });
    // don't wait to send the email
    this.sendEmail(user.email, code).catch((e) =>
      console.error("Code not sent", e.message),
    );
  }

  /** Whether this is the person's code. It works once, for 5 wrong tries. */
  public async useCode(userId: UUID, code: unknown) {
    const active = await this.find({
      userId,
      active: true,
      created_at: OtpQuery.createdAtSearch(),
    });
    // Signing in twice at the same moment makes two. Only the last one counts.
    const [otp] = active.sort(
      (a, b) => +new Date(b.created_at) - +new Date(a.created_at),
    );
    if (!otp || typeof code !== "string") {
      return false;
    }
    // Counted before looking, so many tries at the same moment don't help.
    const key = `tries:one-code:${otp.uid}`;
    const tries = await RedisCache.add(key, 1, OPT_EXPIRE_IN_MINUTES * 60);
    if (tries > CODE_TRIES || !(await compareHash(otp.otp, code))) {
      if (tries >= CODE_TRIES) {
        await this.invalidateAllOtpByUserIdentity(userId);
      }
      return false;
    }
    const used = await this.update(
      { active: false },
      { uid: otp.uid, active: true },
    );
    await this.invalidateAllOtpByUserIdentity(userId);
    return used.length === 1;
  }

  public async otpUser(identifier: string): Promise<UserModel | null> {
    const search: Partial<Record<keyof UserModel, any>> = {};
    if (isEmail(identifier)) {
      search.email = identifier;
    } else {
      search.phone = identifier;
    }

    const user = await this.uq.findOne(search);
    return user || null;
  }
}
