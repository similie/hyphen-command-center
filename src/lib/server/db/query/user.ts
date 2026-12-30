import {
  type UserModel,
  type ChangedUser,
  type UserValidityCheck,
  type UserValidityCheckResponse,
  type UUID,
  type Registration,
  type SiteConfig,
  type Session,
  UserRoles,
  VerificationContext,
} from "$lib/types";
import bcrypt from "bcryptjs";
import { randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, gt, gte, isNull, lte, or, type SQL } from "drizzle-orm";
import {
  AgentCodeTable,
  AgentTable,
  OtpTable,
  PhoneTable,
  RegistrationTable,
  UserConfigTable,
  UserTable,
  VerificationTokenTable,
} from "../schema";
import { InvitationQuery, sameEmail } from "./invitation";
import { ModelQuery } from "./model-query";
import jwt from "jsonwebtoken";
import {
  issuedAt,
  readKnownBrowser,
  readSession,
  SESSION_SECONDS,
  signKnownBrowser,
  signSession,
  validAfterKey,
  wasEnded,
} from "$lib/server/session-token";
import type { SerializeOptions } from "cookie";
import { validate } from "uuid";
import {
  AUTHENTICATION_TOKEN_COOKIE,
  emailRegex,
} from "$lib";
import { error, type RequestEvent } from "@sveltejs/kit";
import { keepBack } from "$lib/server/agent-orders";
import { SystemEmail } from "$lib/server/email";
import { personFields } from "$lib/server/utils/person-fields";
import { secureCookies } from "$lib/server/settings";
import { hashOf } from "$lib/server/utils/security";
import { countTry, uncountTry } from "$lib/server/utils/tries";
import { OtpQuery, VerificationTokenQuery } from "$lib/server/db/query";
import {
  greaterThanEqualModelSearch,
  minutesElapse,
} from "$lib/server/utils/tools";
import { CacheAway, RedisCache } from "$lib/server/cache";

/** Compared with when there is nobody to compare with. Nothing matches it. */
const noPassword = bcrypt.hashSync(randomUUID(), 10);

type PasswordLink =
  | VerificationContext.RESET_PASSWORD
  | VerificationContext.INVITATION;

/** How long a link to choose a password works. */
const PASSWORD_LINK_MINUTES: Record<PasswordLink, number> = {
  [VerificationContext.RESET_PASSWORD]: 15,
  [VerificationContext.INVITATION]: 7 * 24 * 60,
};

/** How long someone can say that they didn't change their password. */
const NOT_ME_MINUTES = 7 * 24 * 60;

/** For accounts whose owner still has to choose one. */
const randomPassword = () => randomBytes(32).toString("base64url");

/** How long a browser may skip the code. */
const TRUSTED_SECONDS = 7 * 24 * 60 * 60;

const FOREIGN_KEY_VIOLATION = "23503";

export class RegistrationQuery extends ModelQuery<Registration> {
  private readonly verifyPath = "/users/account/verify";
  private readonly readyInterval = 60; // 1 hour
  public constructor() {
    super(RegistrationTable);
  }

  public async restrictedAccess(session: UserModel | null, body: any) {
    if (session) {
      return true;
    }

    try {
      const { token } = body;
      if (!token) {
        return false;
      }

      return !!(
        (await this.findActive(token)) ??
        (await new InvitationQuery().findBySecret(token))
      );
    } catch {}
  }

  private buildHref(register: Registration, config: SiteConfig, url: string) {
    const href =
      (url.endsWith("/") ? url.substring(0, url.length - 1) : url) +
      (config.apiBaseUrl.endsWith("/")
        ? config.apiBaseUrl.substring(0, config.apiBaseUrl.length - 1)
        : config.apiBaseUrl) +
      this.verifyPath +
      `/${register.uid}`;
    return href;
  }

  /** Only the owner of an address hears that it has an account. */
  public async tellAccountExists(
    email: string,
    config: SiteConfig,
    url: string,
  ) {
    const key = `account-exists:${email.toLowerCase()}`;
    if (await RedisCache.get(key)) {
      return true;
    }
    const sent = await SystemEmail.send(email, {
      templateName: "exists",
      data: { config, href: `${url.replace(/\/$/, "")}/signin` },
    });
    if (sent) {
      await RedisCache.set(key, true, this.readyInterval * 60);
    }
    return !!sent;
  }

  public async alreadyRegistered(email: string) {
    return (await this.count({ email, active: false })) > 0;
  }

  /** Somebody who signs up. An invitation is opened by its secret only. */
  private async findSignUp(where: SQL | undefined, verified?: boolean) {
    const [found] = await this.db
      .select()
      .from(RegistrationTable)
      .where(
        and(
          where,
          eq(RegistrationTable.active, true),
          isNull(RegistrationTable.linkHash),
          verified ? eq(RegistrationTable.verified, true) : undefined,
        ),
      )
      .orderBy(desc(RegistrationTable.created_at))
      .limit(1);
    return found as Registration | undefined;
  }

  public findPending(email: string) {
    return this.findSignUp(eq(RegistrationTable.email, email));
  }

  /** The registration, if its email address is confirmed and it isn't used. */
  public async findReady(uid: unknown) {
    return typeof uid === "string" && validate(uid)
      ? this.findSignUp(eq(RegistrationTable.uid, uid), true)
      : undefined;
  }

  /** A registration that isn't used yet. */
  public async findActive(uid: unknown) {
    return typeof uid === "string" && validate(uid)
      ? this.findSignUp(eq(RegistrationTable.uid, uid))
      : undefined;
  }

  /**
   * Takes a registration out of use. Only one request can succeed, so it never
   * leads to a second account.
   */
  public async claim(uid: UUID) {
    const claimed = await this.update(
      { active: false, usedAt: new Date() },
      { uid, active: true, verified: true },
    );
    return claimed.length === 1;
  }

  public release(uid: UUID) {
    return this.update({ active: true, usedAt: null }, { uid });
  }

  public generate(values: Partial<Registration>) {
    return this.createOne(values);
  }

  private templateObject(
    register: Registration,
    config: SiteConfig,
    url: string,
  ) {
    const href = this.buildHref(register, config, url);
    return { href, config };
  }

  private sendEmail(register: Registration, config: SiteConfig, url: string) {
    return SystemEmail.send(register.email, {
      templateName: "verify",
      data: this.templateObject(register, config, url),
    });
  }

  public readyResend(readyDate: Date = new Date()) {
    return minutesElapse(readyDate, this.readyInterval);
  }

  public async issueValidation(
    register: Registration,
    config: SiteConfig,
    url: string,
  ): Promise<{ sent: boolean; reason?: string; resend?: string }> {
    const readyDate = register.emailSent;
    try {
      const sent = await this.sendEmail(register, config, url);
      await this.update({ emailSent: new Date() }, { uid: register.uid });
      return { sent: !!sent };
    } catch (e: any) {
      const send: { sent: boolean; reason?: string; resend?: string } = {
        sent: false,
        reason: e.message,
      };
      if (this.readyResend(readyDate)) {
        send.resend = register.uid;
      }
      return send;
    }
  }
}
export class UserQuery extends ModelQuery<UserModel> {
  public static readonly SESSION_COOKIE = AUTHENTICATION_TOKEN_COOKIE;
  /** This browser may skip the code step. */
  public static readonly TRUSTED_BROWSER = "s-trusted-browser";
  /** This browser signed in before, which skips nothing. */
  public static readonly KNOWN_BROWSER = "s-known-browser";
  private readonly passwordResetPath = "/account/forgot-password";
  private readonly saltRounds = 10;
  public constructor() {
    super(UserTable);
  }

  /** Everyone who looks after devices, and didn't say no to emails. */
  public async emailsAboutDevices() {
    const people = await this.db
      .select({ email: UserTable.email })
      .from(UserTable)
      .where(
        and(
          eq(UserTable.active, true),
          gte(UserTable.role, UserRoles.MANAGER),
          eq(UserTable.optOut, false),
          // Somebody who was invited, but never came.
          eq(UserTable.resetPassword, false),
        ),
      );
    return people.map(({ email }) => email);
  }

  /** The session in this request, or null when it can't be used any more. */
  public static async readSession(event: RequestEvent) {
    const token = event.cookies.get(UserQuery.SESSION_COOKIE);
    if (!token) {
      return null;
    }
    try {
      const session = await readSession(token, (key) => RedisCache.get(key));
      const config = await event.locals.config();
      if (config?.twoFactorAuth && !session.code) {
        throw new Error("This site asks for a code");
      }
      return session;
    } catch (e: any) {
      // Then nobody knows whether it still counts, so they stay signed in.
      if (e instanceof CacheAway) {
        throw error(503, { message: "Hyphen is not ready. Try again in a moment." });
      }
      console.warn("Session refused:", e.message);
      return null;
    }
  }

  /**
   * Every session starts here, with the person as the database has them now.
   * `issued` is when the reason for this session was checked, so ending
   * someone's sessions also stops one that is just being made.
   */
  private async issueSession(uid: UUID, code: boolean, issued = Date.now()) {
    const user = await this.findOne({ uid });
    if (!user?.active || user.role < UserRoles.USER) {
      return null;
    }
    return signSession(this.omitPassword(user), issued, code);
  }

  /**
   * Gives this browser a new session. Null when the person has no access. It
   * keeps the time it was first issued, so it ends together with the old one.
   */
  public async renewSession(
    event: RequestEvent,
    session: Session,
    issued = issuedAt(session),
  ) {
    const signed = await this.issueSession(session.uid, !!session.code, issued);
    const renewed = signed && (jwt.decode(signed) as unknown as Session);
    if (!renewed || (await wasEnded(renewed, (key) => RedisCache.get(key)))) {
      return null;
    }
    event.cookies.set(
      UserQuery.SESSION_COOKIE,
      signed,
      this.sessionUserCookieMeta,
    );
    return renewed;
  }

  /** Signs a person out everywhere, on this service and on the API. */
  public static async endSessions(uid: UUID) {
    await RedisCache.set(validAfterKey(uid), Date.now(), SESSION_SECONDS + 60);
    globalThis.socketServer?.endSessions(uid);
  }

  /**
   * Also the phones that would sign in again by themselves. One that does it
   * right now is covered from both sides: its session is from before the end,
   * and a phone that was added meanwhile goes too.
   */
  private async endPhones(uid: UUID) {
    const drop = () => this.db.delete(PhoneTable).where(eq(PhoneTable.person, uid));
    await drop();
    await UserQuery.endSessions(uid);
    await drop();
  }

  /** A new role, active state or password ends that person's sessions. */
  public override async update(
    values: Partial<UserModel>,
    where: Partial<Record<keyof UserModel, any>>,
  ) {
    const before = await this.find(where);
    const updated = await super.update(values, where);
    for (const user of updated) {
      const old = before.find(({ uid }) => uid === user.uid);
      await this.afterChange(user, old, !!values.password);
    }
    return updated;
  }

  private async afterChange(
    user: UserModel,
    old: UserModel | undefined,
    newPassword = false,
  ) {
    const moved = old?.email !== user.email;
    if (newPassword || moved) {
      // Earlier links are of no use any more, or went to the wrong person.
      const context: string[] = Object.keys(PASSWORD_LINK_MINUTES);
      if (moved) context.push(VerificationContext.NOT_ME);
      await new VerificationTokenQuery().update(
        { valid: false },
        { userId: user.uid, context },
      );
    }
    if (moved) await new OtpQuery().invalidateAllOtpByUserIdentity(user.uid);
    const sameAccess =
      old && old.role === user.role && old.active === user.active;
    // With another role, a phone may stay. It gets the new one by itself.
    if (newPassword || !user.active || user.role < UserRoles.USER) {
      await this.endPhones(user.uid);
    } else if (!sameAccess) {
      await UserQuery.endSessions(user.uid);
    }
  }

  /** The person an editor wants to change, if the editor may change them. */
  private async personFor(editor: UserModel, uid: unknown) {
    if (typeof uid !== "string" || !validate(uid)) {
      throw error(400, "Choose one person");
    }
    const self = editor.uid === uid;
    if (!self && !UserQuery.isAdminUser(editor)) {
      throw error(403, "You can only change your own account");
    }
    const person = await this.findOne({ uid });
    if (!person) {
      throw error(404, "User not found");
    }
    if (person.role >= UserRoles.ADMIN && editor.role < UserRoles.ADMIN) {
      throw error(403, "Only an admin can change an admin");
    }
    return { person, self };
  }

  private async checkFree(values: Partial<UserModel>, uid?: UUID) {
    for (const field of ["username", "email"] as const) {
      if (!values[field]) {
        continue;
      }
      const taken = await this.db
        .select({ uid: UserTable.uid })
        .from(UserTable)
        .where(
          field === "email"
            ? sameEmail(UserTable.email, values.email!)
            : eq(UserTable.username, values.username!),
        );
      if (taken.some((user) => user.uid !== uid)) {
        throw error(409, `This ${field} is taken`);
      }
    }
  }

  /**
   * Runs a change that may take away an admin. Two admins doing this to each
   * other at the same moment wait for one another, so one always stays.
   */
  private keepAnAdmin<T>(
    uid: UUID,
    losesAdmin: boolean,
    change: (tx: Parameters<Parameters<typeof this.db.transaction>[0]>[0]) => Promise<T>,
  ) {
    return this.db.transaction(async (tx) => {
      if (losesAdmin) {
        const admins = await tx
          .select({ uid: UserTable.uid })
          .from(UserTable)
          .where(
            and(
              eq(UserTable.role, UserRoles.ADMIN),
              eq(UserTable.active, true),
              // Someone who never chose a password can't take over.
              eq(UserTable.resetPassword, false),
            ),
          )
          .orderBy(UserTable.uid)
          .for("update");
        if (!admins.some((admin) => admin.uid !== uid)) {
          throw error(409, "The last admin has to stay");
        }
      }
      return change(tx);
    });
  }

  /**
   * Changes one person. Every rule about who may change what is here. Somebody
   * who waited and may come in now gets an email, because nobody else says so.
   */
  public async changePerson(
    editor: UserModel,
    uid: unknown,
    body: unknown,
    site: { config: SiteConfig | null; url: string },
  ): Promise<ChangedUser> {
    const { person, self } = await this.personFor(editor, uid);
    const values = personFields(body, UserQuery.isAdminUser(editor));
    if (!Object.keys(values).length) {
      throw error(400, "Nothing to change");
    }
    const { role = person.role, active = person.active } = values;
    if (self && (role !== person.role || active !== person.active)) {
      throw error(403, "Someone else has to change your role");
    }
    if (role !== person.role) {
      UserQuery.checkRole(editor, role);
    }
    await this.checkFree(values, person.uid);

    const isActiveAdmin = (r: UserRoles, a: boolean) =>
      a && r === UserRoles.ADMIN;
    const [updated] = await this.keepAnAdmin(
      person.uid,
      !person.resetPassword &&
        isActiveAdmin(person.role, person.active) &&
        !isActiveAdmin(role, active),
      async (tx) => {
        if (role === UserRoles.BLOCKED || !active) {
          // One of them may be for another address of their own.
          await tx
            .delete(RegistrationTable)
            .where(InvitationQuery.openFrom(person.uid));
        }
        return tx
          .update(UserTable)
          .set(values as Partial<typeof UserTable.$inferInsert>)
          .where(eq(UserTable.uid, person.uid))
          .returning();
      },
    );
    if (!updated) {
      throw error(404, "User not found");
    }
    const user = this.omitPassword(updated as UserModel);
    await this.afterChange(user, person);
    const letIn =
      person.active &&
      person.role === UserRoles.GUEST &&
      user.active &&
      user.role > UserRoles.GUEST;
    if (!site.config) return user;
    if (letIn) {
      const told = await UserQuery.tellLetIn(user, site.config, site.url);
      return { ...user, told };
    }
    const told = await UserQuery.tellDetails(
      editor,
      { old: person, user },
      site.config,
      site.url,
    );
    return told === undefined ? user : { ...user, told };
  }

  /**
   * Tells someone what they sign in with now, and their old address that it
   * isn't theirs any more. Says whether they got the first one.
   */
  private static async tellDetails(
    editor: UserModel,
    { old, user }: { old: UserModel; user: UserModel },
    config: SiteConfig,
    url: string,
  ) {
    const email = user.email === old.email ? undefined : user.email;
    const username =
      user.username === old.username || editor.uid === user.uid
        ? undefined
        : user.username;
    const canSignIn = user.active && user.role > UserRoles.GUEST;
    if (!canSignIn || !(email || username)) return undefined;
    const by = editor.name;
    const [sent] = await Promise.all([
      SystemEmail.send(user.email, {
        templateName: "details",
        data: {
          config,
          href: `${url.replace(/\/$/, "")}/signin`,
          by,
          email,
          username,
        },
      }),
      email &&
        SystemEmail.send(old.email, {
          templateName: "moved",
          data: { config, by, at: new Date() },
        }),
    ]);
    return !!sent;
  }

  public static checkRole(editor: UserModel, role: UserRoles) {
    if (role >= UserRoles.ADMIN && editor.role < UserRoles.ADMIN) {
      throw error(403, "Only an admin can make an admin");
    }
  }

  /**
   * Removes someone who is blocked, or who was never let in. Blocking first
   * keeps a wrong click from being final.
   */
  public async removePerson(editor: UserModel, uid: unknown) {
    const { person, self } = await this.personFor(editor, uid);
    if (self) {
      throw error(403, "Someone else has to remove your account");
    }
    const outside = or(
      lte(UserTable.role, UserRoles.GUEST),
      eq(UserTable.active, false),
    );
    try {
      await this.db.transaction(async (tx) => {
        const [found] = await tx
          .select({ uid: UserTable.uid })
          .from(UserTable)
          .where(and(eq(UserTable.uid, person.uid), outside))
          .for("update");
        if (!found) {
          throw error(409, "Block them first");
        }
        for (const table of [
          VerificationTokenTable,
          OtpTable,
          UserConfigTable,
        ]) {
          await tx.delete(table).where(eq(table.userId, person.uid));
        }
        await tx.delete(UserTable).where(eq(UserTable.uid, person.uid));
        if (person.active && person.role === UserRoles.GUEST) {
          // Declined, not blocked, so the address may be used to ask again.
          await tx
            .delete(RegistrationTable)
            .where(eq(RegistrationTable.uid, person.uid));
        }
      });
    } catch (e: any) {
      if ((e.cause ?? e).code === FOREIGN_KEY_VIOLATION) {
        throw error(409, "Other records belong to this person. Block them instead");
      }
      throw e;
    }
    await UserQuery.endSessions(person.uid);
    return this.omitPassword(person);
  }

  /**
   * For a lost phone or laptop. Ends every session, and no browser may skip
   * the emailed code any more.
   */
  public async signOutPerson(editor: UserModel, uid: unknown) {
    const { person } = await this.personFor(editor, uid);
    await UserQuery.invalidateBrowserSessions(person);
    await this.endPhones(person.uid);
  }

  /** Emails a link to choose a new password. */
  public async sendResetLink(
    editor: UserModel,
    uid: unknown,
    config: SiteConfig,
    url: string,
  ) {
    const { person } = await this.personFor(editor, uid);
    return this.sendPasswordLink(person, config, url);
  }

  /** Whether this browser passed the code step for this person lately. */
  public static async isTrustedBrowser(event: RequestEvent, uid: UUID) {
    const token = event.cookies.get(UserQuery.TRUSTED_BROWSER);
    if (!token) {
      return false;
    }
    const vt = new VerificationTokenQuery();
    const found = await vt.count({
      token: hashOf(token),
      userId: uid,
      valid: true,
      context: VerificationContext.AUTHENTICATION,
      created_at: greaterThanEqualModelSearch(TRUSTED_SECONDS / 60),
    });
    return found > 0;
  }

  /**
   * The role for people who sign up themselves: the Default User Role from the
   * settings, but never more than a Visitor. An admin can raise it later.
   */
  public static signUpRole(config: SiteConfig | null): UserRoles {
    return Math.min(config?.defaultRole ?? UserRoles.GUEST, UserRoles.USER);
  }

  public static isAdminUser(user: UserModel | null) {
    return user !== null && user.role >= UserRoles.USER_MANAGER;
  }

  public static async isAdmin(event: RequestEvent) {
    const session = await event.locals.auth();
    if (!session || !UserQuery.isAdminUser(session.user)) {
      return null;
    }

    return session!.user;
  }

  public static async sessionUser(event: RequestEvent) {
    const session = await event.locals.auth();
    if (!session) {
      return null;
    }
    return session.user || null;
  }

  public static invalidateBrowserSessions(
    user: UserModel,
    context: string = VerificationContext.AUTHENTICATION,
  ) {
    const vt = new VerificationTokenQuery();
    return vt.update({ valid: false }, { userId: user.uid, context });
  }

  public static invalidateBrowserToken(token: string) {
    const vt = new VerificationTokenQuery();
    return vt.update({ valid: false }, { token: hashOf(token) });
  }

  public static async buildUserToken(
    user: UserModel,
    context: string = VerificationContext.AUTHENTICATION,
    invalidateAll = false,
  ) {
    const vt = new VerificationTokenQuery();
    // if we do this, it will remove the user from all browser sessions
    if (invalidateAll) {
      await this.invalidateBrowserSessions(user, context);
    }
    return vt.createToken(user, context);
  }

  public static getSession(event: RequestEvent) {
    const { cookies } = event;
    return cookies.get(UserQuery.SESSION_COOKIE) || "";
  }

  public async updatePassword(password: string, uid: UUID) {
    const hashedPassword = await this.hash(password);
    const updated = await this.update(
      { password: hashedPassword, resetPassword: false },
      { uid },
    );
    return this.omitPassword(updated.pop() as UserModel);
  }

  async valid(validity: UserValidityCheck): Promise<UserValidityCheckResponse> {
    const validityCheck: UserValidityCheckResponse = {};
    for (const key in validity) {
      const paramName = key as keyof UserValidityCheck;
      if (!validity[paramName]) {
        continue;
      }
      const value = validity[paramName] as string;
      const param: Partial<Record<keyof UserModel, string>> = { [key]: value };
      const results = await this.select().where(this.where(param));
      validityCheck[paramName] = results.length === 0;
    }

    return validityCheck;
  }

  public isEmailVerified(identifier: string) {
    return emailRegex.test(identifier);
  }

  public isTokenExpiring(decoded: jwt.JwtPayload, thresholdInSeconds = 300) {
    if (!decoded.exp) {
      return false;
    }

    const currentTime = Math.floor(Date.now() / 1000);
    const timeRemaining = decoded.exp - currentTime;
    if (timeRemaining < 0) {
      throw new Error("Token has already expired");
    }
    // Check if the token is about to expire within the threshold
    return timeRemaining < thresholdInSeconds;
  }

  public get sessionUserCookieMeta(): SerializeOptions & {
    path: string;
  } {
    return {
      path: "/",
      httpOnly: true,
      secure: secureCookies(),
      maxAge: 60 * 60, // 1 hour
      sameSite: "strict",
    };
  }

  private hash(password: string) {
    return bcrypt.hash(password, this.saltRounds);
  }

  private compare(password: string, hash: string) {
    return bcrypt.compare(password, hash);
  }

  public omitPassword(user: UserModel): UserModel {
    if (user && user?.password) {
      delete user?.password;
    }
    return user;
  }

  public async validPassword(password: unknown, uid: UUID) {
    const user = await this.findOne({ uid });
    return (
      typeof password === "string" &&
      !!user?.password &&
      (await this.compare(password, user.password))
    );
  }

  public override async createOne(
    values: Partial<UserModel>,
    resetPassword = true,
  ): Promise<UserModel> {
    const password = values.password;
    if (!password) {
      throw new Error("We need a password to generate a user account");
    }
    values.password = await this.hash(password);
    values.resetPassword = resetPassword;

    const created = await super.createOne({ ...values });
    if (!created) {
      throw new Error("Could not create user account");
    }
    delete created?.password;
    return created;
  }

  /**
   * Signs someone in on this browser. With `code`, they proved that they can
   * read their email, and this browser may skip that step for a week.
   */
  public async startSession(
    event: RequestEvent,
    user: UserModel,
    { code, issued }: { code: boolean; issued: number },
  ) {
    const signed = await this.issueSession(user.uid, code, issued);
    if (!signed) {
      return false;
    }
    const { cookies } = event;
    cookies.set(UserQuery.SESSION_COOKIE, signed, this.sessionUserCookieMeta);
    const { value, maxAge } = signKnownBrowser(user.uid);
    cookies.set(UserQuery.KNOWN_BROWSER, value, {
      ...this.sessionUserCookieMeta,
      maxAge,
    });
    if (code) {
      const old = cookies.get(UserQuery.TRUSTED_BROWSER);
      if (old) {
        await UserQuery.invalidateBrowserToken(old);
      }
      const token = await UserQuery.buildUserToken(user);
      cookies.set(UserQuery.TRUSTED_BROWSER, token, {
        ...this.sessionUserCookieMeta,
        maxAge: TRUSTED_SECONDS,
      });
    }
    return true;
  }

  /** Signs the person out here and in every other browser. */
  public static async logout(event: RequestEvent) {
    const token = event.cookies.get(UserQuery.SESSION_COOKIE);
    if (!token) {
      return;
    }
    UserQuery.forgetSession(event);
    try {
      // One that was ended already has no say over newer ones.
      const { uid } = await readSession(token, (key) => RedisCache.get(key));
      await UserQuery.endSessions(uid);
    } catch (e: any) {
      console.warn("No sessions ended:", e.message);
    }
  }

  /** Removes the session from this browser only. */
  public static forgetSession(event: RequestEvent) {
    event.cookies.delete(UserQuery.SESSION_COOKIE, {
      path: "/",
      secure: secureCookies(),
    });
  }

  /** The next sign-in on this browser needs a code again. */
  public static async forgetBrowser(event: RequestEvent) {
    const token = event.cookies.get(UserQuery.TRUSTED_BROWSER);
    if (token) {
      await UserQuery.invalidateBrowserToken(token);
      event.cookies.delete(UserQuery.TRUSTED_BROWSER, {
        path: "/",
        secure: secureCookies(),
      });
    }
  }

  /**
   * The person, when the password is right. An unknown name, a wrong password
   * and a blocked account are the same to the caller, and take as long.
   */
  async login(
    event: RequestEvent,
    credentials: { identifier: unknown; password: unknown },
  ): Promise<UserModel | "limited" | null> {
    const { identifier, password } = credentials;
    if (typeof identifier !== "string" || typeof password !== "string") {
      return null;
    }
    const over = await countTry(event, "sign-in", identifier);
    if (over === "address") {
      return "limited";
    }
    const [user] = (await this.select().where(
      and(
        eq(
          this.isEmailVerified(identifier)
            ? UserTable.email
            : UserTable.username,
          identifier,
        ),
        eq(UserTable.active, true),
        gt(UserTable.role, UserRoles.BLOCKED),
      ),
    )) as UserModel[];
    // Others can use up an account's tries, but not lock its owner out of a
    // browser they signed in with before. That one has its own tries.
    const known =
      over &&
      user &&
      readKnownBrowser(event.cookies.get(UserQuery.KNOWN_BROWSER), user.uid);
    if (over && (!known || (await countTry(event, "sign-in", known)))) {
      return "limited";
    }
    const match = await this.compare(password, user?.password ?? noPassword);
    if (!user || !match) {
      return null;
    }
    await uncountTry(event, "sign-in", identifier);
    if (known) {
      await uncountTry(event, "sign-in", known);
    }
    return this.omitPassword(user);
  }

  private buildPasswordChangeHref(token: string, url: string) {
    const href =
      (url.endsWith("/") ? url.substring(0, url.length - 1) : url) +
      this.passwordResetPath +
      `/${token}`;
    return href;
  }

  public async hasActivePasswordSession(user: UserModel) {
    const vt = new VerificationTokenQuery();
    const search = {
      userId: user.uid,
      context: VerificationContext.RESET_PASSWORD,
      created_at: greaterThanEqualModelSearch(15),
      valid: true,
    };
    const token = await vt.findOne(search);
    return !!token && token.valid;
  }

  /**
   * Sends someone a link to choose a new password. Earlier ones stop working.
   * The caller gets the link too, for when email fails.
   */
  public async sendPasswordLink(
    user: UserModel,
    config: SiteConfig,
    url: string,
  ) {
    const context = VerificationContext.RESET_PASSWORD;
    await UserQuery.invalidateBrowserSessions(user, context);
    const token = await UserQuery.buildUserToken(user, context);
    const link = this.buildPasswordChangeHref(token, url);
    const sent = await SystemEmail.send(user.email, {
      templateName: "password",
      data: { href: link, config },
    });
    return { sent: !!sent, link };
  }

  private static async tellLetIn(
    { email, role }: UserModel,
    config: SiteConfig,
    url: string,
  ) {
    const href = `${url.replace(/\/$/, "")}/signin`;
    return !!(await SystemEmail.send(email, {
      templateName: "approved",
      data: { config, href, role },
    }));
  }

  /** Tells someone that their password changed, in case it wasn't them. */
  public static async tellPasswordChanged(
    user: UserModel,
    config: SiteConfig,
    url: string,
  ) {
    try {
      const token = await this.buildUserToken(user, VerificationContext.NOT_ME);
      await SystemEmail.send(user.email, {
        templateName: "changed",
        data: {
          config,
          href: `${url.replace(/\/$/, "")}/account/not-me/${token}`,
          at: new Date(),
        },
      });
    } catch (e: any) {
      console.error("Password change not reported", e.message);
    }
  }

  /**
   * For someone who didn't change their password. Signs everyone out, makes
   * the new password useless, and emails them a link to choose another one.
   */
  public async undoPasswordChange(
    token: string,
    config: SiteConfig,
    url: string,
  ) {
    const vt = new VerificationTokenQuery();
    const [link] = await vt.update(
      { valid: false },
      { token: hashOf(token), valid: true, context: VerificationContext.NOT_ME },
    );
    const user =
      link &&
      !minutesElapse(new Date(link.created_at), NOT_ME_MINUTES) &&
      (await this.findOne({ uid: link.userId, active: true }));
    if (!user) {
      return null;
    }
    await UserQuery.invalidateBrowserSessions(user);
    await UserQuery.invalidateBrowserSessions(
      user,
      VerificationContext.NOT_ME,
    );
    await this.updatePassword(randomPassword(), user.uid);
    // Whoever chose that password could have connected an agent.
    const ended = await this.db
      .delete(AgentTable)
      .where(eq(AgentTable.person, user.uid))
      .returning({ uid: AgentTable.uid });
    await this.db.delete(AgentCodeTable).where(eq(AgentCodeTable.person, user.uid));
    await this.keepBackFor(config, user.uid, ended.map(({ uid }) => uid));
    const { sent } = await this.sendPasswordLink(user, config, url);
    return { sent };
  }

  /**
   * Cancels what agents of this person have waiting, when nobody is signed in
   * here. The session is only for the API, and never sent out.
   */
  public async keepBackFor(
    config: SiteConfig | null,
    person: UUID,
    agents: string[],
  ) {
    if (!agents.length) return;
    const session = await this.issueSession(person, true);
    await keepBack(config, session ?? "", agents);
  }

  /** A "wasn't me" link that still works, without using it. */
  public static async findNotMeLink(token: string) {
    const link = await new VerificationTokenQuery().findOne({
      token: hashOf(token),
      valid: true,
      context: VerificationContext.NOT_ME,
    });
    const works =
      link && !minutesElapse(new Date(link.created_at), NOT_ME_MINUTES);
    return works ? link : null;
  }

  /** A link to choose a password that still works, without using it. */
  public static async findPasswordLink(token: string) {
    const link = await new VerificationTokenQuery().findOne({
      token: hashOf(token),
      valid: true,
      context: Object.keys(PASSWORD_LINK_MINUTES),
    });
    const works =
      link &&
      !minutesElapse(
        new Date(link.created_at),
        PASSWORD_LINK_MINUTES[link.context as PasswordLink],
      );
    return works ? link : null;
  }

  /**
   * Without working email nobody could get in, so an admin may pass a link on
   * by hand. Nobody else sees one.
   */
  public static linkFor(editor: UserModel, sent: boolean, link: string) {
    return !sent && editor.role >= UserRoles.ADMIN ? { link } : {};
  }

  /** Whose password a link is for. A link works once, and only in time. */
  public static async usePasswordLink(token: string) {
    const vt = new VerificationTokenQuery();
    const [link] = await vt.update(
      { valid: false },
      {
        token: hashOf(token),
        valid: true,
        context: Object.keys(PASSWORD_LINK_MINUTES),
      },
    );
    if (!link) {
      return null;
    }
    const minutes = PASSWORD_LINK_MINUTES[link.context as PasswordLink];
    const expired = minutesElapse(new Date(link.created_at), minutes);
    const first = link.context === VerificationContext.INVITATION;
    return { userId: link.userId as UUID, expired, first };
  }
}
