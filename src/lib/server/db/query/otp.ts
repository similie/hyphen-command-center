import { randomBytes } from "node:crypto";
import { otpValueGen } from "$lib/utils/security";
import {
  type OTP,
  type SiteConfig,
  type UserModel,
  type UUID,
  type VerificationToken,
} from "$lib/types/models";
import { greaterThanModelSearch } from "$lib/server/utils/tools";
import {
  compareHash,
  hashOf,
  OPT_EXPIRE_IN_MINUTES,
  toHash,
} from "$lib/server/utils/security";
import { RedisCache } from "$lib/server/cache/redis";
import { OtpTable, VerificationTokenTable } from "../schema";
import { ModelQuery } from "./model-query";
import { SystemEmail } from "$lib/server/email";

export class VerificationTokenQuery extends ModelQuery<VerificationToken> {
  public constructor() {
    super(VerificationTokenTable);
  }

  /** Only the person gets the token. To find it again, look for its hash. */
  public async createToken(user: UserModel, context?: string): Promise<string> {
    const token = randomBytes(32).toString("hex");
    const created = await this.createOne({
      token: hashOf(token),
      valid: true,
      userId: user.uid,
      context,
    });
    if (!created) {
      throw new Error("Failed to generate token");
    }
    return token;
  }
}

const CODE_TRIES = 5;

export class OtpQuery extends ModelQuery<OTP> {
  constructor() {
    super(OtpTable);
  }

  private sendEmail(email: string, passcode: string, config: SiteConfig) {
    return SystemEmail.send(email, {
      templateName: "otp",
      data: { passcode, expire: OPT_EXPIRE_IN_MINUTES, config },
    });
  }

  public static createdAtSearch(time = OPT_EXPIRE_IN_MINUTES) {
    return greaterThanModelSearch(time);
  }

  public async invalidateAllOtpByUserIdentity(userId: UUID) {
    return this.update({ active: false }, { userId, active: true });
  }

  /** Emails a new code. Only its hash is stored, and earlier codes end. */
  public async loginOtp(user: UserModel, config: SiteConfig) {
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
    this.sendEmail(user.email, code, config).catch((e) =>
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
}
