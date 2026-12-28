import {
  type UserModel,
  type UserValidityCheck,
  type UserValidityCheckResponse,
  type UUID,
  type Registration,
  type SiteConfig,
  type Session,
  UserRoles,
  VerificationContext,
  type VerificationToken,
} from "$lib/types";
import bcrypt from "bcryptjs";
import { eq, and, gt, lte, or, ilike } from "drizzle-orm";
import { UserTable, RegistrationTable } from "../schema";
import { ModelQuery } from "./model-query";
import jwt from "jsonwebtoken";
import {
  readSession,
  SESSION_SECONDS,
  signSession,
  validAfterKey,
} from "$lib/server/session-token";
import { serialize, type SerializeOptions } from "cookie";
import { validate } from "uuid";
import {
  AUTHENTICATION_TOKEN_COOKIE,
  CacheKeys,
  createCacheKey,
  EllipsiesConnector,
  emailRegex,
  isUUID,
} from "$lib";
import type { RequestEvent } from "@sveltejs/kit";
import { SystemEmail } from "$lib/server/email";
import { SendJson } from "$lib/server/utils/http";
import { VerificationTokenQuery } from "$lib/server/db/query";
import {
  greaterThanEqualModelSearch,
  minutesElapse,
} from "$lib/server/utils/tools";
import { RedisCache } from "$lib/server/cache";

/** Compared with when there is nobody to compare with. Nothing matches it. */
const noPassword = bcrypt.hashSync(crypto.randomUUID(), 10);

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

      const registration = await this.findOne({ uid: token });
      if (!registration) {
        return false;
      }
      return registration?.active;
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

  public async alreadyRegistered(email: string) {
    return (await this.count({ email, active: false })) > 0;
  }

  public async findPending(email: string) {
    return (await this.find({ email, active: true })).pop();
  }

  /** The registration, if its email address is confirmed and it isn't used. */
  public async findReady(uid: unknown) {
    if (typeof uid !== "string" || !validate(uid)) {
      return undefined;
    }
    return this.findOne({ uid: uid as UUID, active: true, verified: true });
  }

  /**
   * Takes a registration out of use. Only one request can succeed, so it never
   * leads to a second account.
   */
  public async claim(uid: UUID) {
    const claimed = await this.update(
      { active: false },
      { uid, active: true, verified: true },
    );
    return claimed.length === 1;
  }

  public release(uid: UUID) {
    return this.update({ active: true }, { uid });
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
    return { name: register.name, href, config };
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
  public static readonly TRUSTED_BROWSER = "s-trusted-browser";
  private readonly passwordResetPath = "/account/forgot-password";
  private readonly saltRounds = 10;
  public constructor(private userModel?: UserModel) {
    super(UserTable);
  }

  /** The session in this request, or null when it can't be used any more. */
  public static async readSession(event: RequestEvent) {
    const token = event.cookies.get(UserQuery.SESSION_COOKIE);
    if (!token) {
      return null;
    }
    try {
      return await readSession(token, (key) => RedisCache.get(key));
    } catch (e: any) {
      console.warn("Session refused:", e.message);
      return null;
    }
  }

  /**
   * Every session starts here, with the person as the database has them now.
   * `issued` is when the reason for this session was checked, so ending
   * someone's sessions also stops one that is just being made.
   */
  private async issueSession(uid: UUID, issued = Date.now()) {
    const user = await this.findOne({ uid });
    if (!user?.active || user.role < UserRoles.USER) {
      return null;
    }
    return signSession(this.omitPassword(user), issued);
  }

  /** Gives this browser a new session. Null when the person has no access. */
  public async renewSession(event: RequestEvent, uid: UUID) {
    const signed = await this.issueSession(uid);
    if (!signed) {
      return null;
    }
    event.cookies.set(
      UserQuery.SESSION_COOKIE,
      signed,
      this.sessionUserCookieMeta,
    );
    return jwt.decode(signed) as unknown as Session;
  }

  /** Signs a person out everywhere, on this service and on the API. */
  private static async endSessions(uid: UUID) {
    await RedisCache.set(validAfterKey(uid), Date.now(), SESSION_SECONDS + 60);
    globalThis.socketServer?.endSessions(uid);
  }

  /** A new role, active state or password ends that person's sessions. */
  public override async update(
    values: Partial<UserModel>,
    where: Partial<Record<keyof UserModel, any>>,
  ) {
    const access = ["role", "active"] as const;
    const before = access.some((key) => key in values)
      ? await this.find(where)
      : [];
    const updated = await super.update(values, where);
    for (const user of updated) {
      const old = before.find(({ uid }) => uid === user.uid);
      if (values.password || (old && access.some((k) => old[k] !== user[k]))) {
        await UserQuery.endSessions(user.uid);
      }
    }
    return updated;
  }

  public override async destroy(values: Partial<UserModel>) {
    const removed = await super.destroy(values);
    for (const { uid } of removed ?? []) {
      await UserQuery.endSessions(uid);
    }
    return removed;
  }

  public static async findVerificationToken(token: string) {
    const vt = new VerificationTokenQuery();
    return vt.findOne({ token });
  }

  public async getCounts() {
    const query = `SELECT
  COALESCE(p.name, 'all') AS plan,
  COUNT(*)::int4                AS count
FROM api_key AS k
JOIN api_plan AS p
  ON k.plan = p.uid
WHERE k.active IS TRUE
GROUP BY ROLLUP(p.name)
ORDER BY
  -- put the total first (labeled “all”), then alphabetically:
  CASE WHEN p.name IS NULL THEN 0 ELSE 1 END,
  plan;`;
    return this.db.execute(query);
  }

  public async metrics() {
    const total = await this.countAll();
    const active = await this.count({ active: true });
    const inactive = await this.count({ active: false });
    const counts = await this.getCounts();
    return {
      total,
      active,
      inactive,
      counts,
    };
  }

  public static applyHyphenApiBase(event: RequestEvent, config: SiteConfig) {
    const { cookies } = event;
    const getUrl = (config: SiteConfig) => {
      return process.env.SIBLING_API_URL || config?.applicationApi || undefined;
    };
    const sessionToken = cookies.get(UserQuery.SESSION_COOKIE);
    if (!sessionToken) {
      return;
    }
    EllipsiesConnector.start(getUrl(config)).cookieValue = sessionToken;
  }

  public static async isValidUser(
    uid: UUID,
    trustedId: string,
  ): Promise<boolean> {
    CacheKeys.SESSION_VALIDATION;
    const key = createCacheKey(
      CacheKeys.SESSION_VALIDATION,
      `${uid}:${trustedId}`,
    );
    const cached = await RedisCache.get<VerificationToken>(key);
    if (cached !== null) {
      return cached.valid;
    }
    const vt = new VerificationTokenQuery();
    const token = await vt.findOne({ userId: uid, token: trustedId });
    if (token) {
      await RedisCache.set(key, token); // Cache for 1 hour
    }
    return token?.valid ?? false;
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
    return vt.update({ valid: false }, { token });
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

  public static filterPasswords(users: UserModel[] | UserModel) {
    const uq = new UserQuery();
    return uq.filterAllPasswords(Array.isArray(users) ? users : [users]);
  }

  private filterAllPasswords(users: UserModel[]) {
    return users.map((user) => this.omitPassword(user));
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

  private processSearchParams(
    search: string = "",
    active = true,
    role?: number,
  ) {
    if (!this.userModel) {
      throw new Error("User not found");
    }

    // is search is a url get the last slash part
    if (search && search.match(/^https?:\/\//)) {
      const parts = search.split("/");
      search = parts.pop() || "";
    }

    const searchConditions = search
      ? [
          ilike(UserTable.email, `%${search.toLowerCase()}%`),
          ilike(UserTable.username, `%${search.toLowerCase()}%`),
          ilike(UserTable.name, `%${search.toLowerCase()}%`),

          // cast uid to text so ilike works
        ]
      : [];
    if (search && isUUID(search)) {
      searchConditions.length = 0;
      searchConditions.push(eq(UserTable.uid, search));
    }

    const searchRole =
      typeof role !== "undefined" && role > -1 && role < this.userModel.role
        ? eq(UserTable.role, role)
        : lte(UserTable.role, this.userModel.role);

    return and(
      searchRole,
      eq(UserTable.active, active),
      searchConditions.length > 0 ? or(...searchConditions) : undefined,
    );
  }

  async countAllSearchUsers(search: string = "", active = true, role?: number) {
    const count = await this.db.$count(
      UserTable,
      this.processSearchParams(search, active, role),
    );
    return count;
  }

  async all(
    skip = 0,
    limit = 0,
    active = true,
    search?: string,
    role?: number,
  ) {
    const query = this.select()
      .where(this.processSearchParams(search, active, role))
      .orderBy(UserTable.name);

    if (skip) {
      query.offset(skip);
    }

    if (limit) {
      query.limit(limit);
    }

    const users = (await query.execute()) as UserModel[];
    return this.filterAllPasswords(users);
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

  public static setTokenToHeaders(sessionJWTToken: String) {
    return {
      Authorization: `Bearer ${sessionJWTToken}`,
    };
  }

  public get sessionUserCookieMeta(): SerializeOptions & {
    path: string;
  } {
    const isSecure =
      process.env.NODE_ENV === "production" &&
      process.env.SECURE_HOST === "true";
    return {
      path: "/",
      httpOnly: false,
      secure: isSecure,
      maxAge: 60 * 60, // 1 hour
      sameSite: "strict",
    };
  }

  public cookieDetails(signedUser: string) {
    return serialize(
      UserQuery.SESSION_COOKIE,
      signedUser,
      this.sessionUserCookieMeta,
    );
  }

  public cookieHeaders(signedUser: string) {
    return {
      "Set-Cookie": this.cookieDetails(signedUser),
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

  private async rebuildWithPassword(user: Partial<UserModel>) {
    const { password, ...rest } = user;
    if (!password) {
      throw new Error("Password is required");
    }
    const hashedPassword = await this.hash(password);
    return {
      ...rest,
      password: hashedPassword,
    };
  }

  private stripPubliclyAlteredFields(
    user: Partial<UserModel>,
  ): Partial<UserModel> {
    const keys: (keyof UserModel)[] = [
      "registered",
      "role",
      "active",
      "uid",
      "email_verified",
      "resetPassword",
    ];
    const rest = { ...user };
    for (const key of keys) {
      delete rest[key];
    }
    return rest as Partial<UserModel>;
  }

  public async updateUser(
    values: Partial<UserModel>,
    where: Partial<Record<keyof UserModel, any>>,
  ) {
    const sendUpdate = values.password
      ? await this.rebuildWithPassword(values)
      : values;

    if (this.userModel && UserQuery.isAdminUser(this.userModel)) {
      const updated = await this.update(sendUpdate, where);
      return this.filterAllPasswords(updated as UserModel[]);
    }
    const users = await this.find(where);
    for (const user of users) {
      if (!this.userModel || this.userModel.uid !== user.uid) {
        throw new Error("Unauthorized");
      }
    }
    const updated = await this.update(
      this.stripPubliclyAlteredFields(sendUpdate),
      where,
    );
    return this.filterAllPasswords(updated as UserModel[]);
  }

  public async insertUser(payload: Partial<UserModel>) {
    const user = await this.rebuildWithPassword(payload);
    const results = await this.insert(user);
    return this.omitPassword(results.pop() as UserModel);
  }

  public async validPassword(password: string, userUid: UUID) {
    const results = await this.select().where(eq(UserTable.uid, userUid));
    const [user] = results;
    if (!user) {
      throw new Error("User not found");
    }
    const match = await this.compare(password, user.password);
    if (!match) {
      throw new Error("Password does not match");
    }
    return { valid: true };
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

  setTrustedCookie = (value = "true") => {
    const isSecure =
      process.env.NODE_ENV === "production" &&
      process.env.SECURE_HOST === "true";
    const trustedCookie = serialize(
      UserQuery.TRUSTED_BROWSER, // e.g. "s-trusted-browser"
      value, // or any value to indicate trust
      {
        path: "/",
        httpOnly: false,
        secure: isSecure,
        maxAge: 7 * 24 * 60 * 60, // 1 week in seconds
        sameSite: "strict",
      },
    );
    return trustedCookie;
  };

  setTrustedCookieResponse(data: any = {}, setValue?: string) {
    const headers = new Headers({
      "Content-Type": "application/json",
    });
    headers.append("Set-Cookie", this.setTrustedCookie(setValue));
    return new Response(JSON.stringify(data), {
      status: 200,
      headers: headers,
    });
  }

  async setLoginCookie(
    user: UserModel,
    trusted = false,
    setValue?: string,
    issued?: number,
  ): Promise<Response> {
    const signed = await this.issueSession(user.uid, issued);
    if (!signed) {
      return SendJson({ success: true, pending: true, user });
    }
    const cookieHeaders = [this.cookieDetails(signed)];
    if (trusted) {
      cookieHeaders.push(this.setTrustedCookie(setValue));
    }
    const headers = new Headers({
      "Content-Type": "application/json",
    });
    cookieHeaders.forEach((cookie) => headers.append("Set-Cookie", cookie));
    return new Response(JSON.stringify({ success: true, user: user }), {
      status: 200,
      headers: headers,
    });
  }

  public static logout(event: RequestEvent) {
    event.cookies.delete(UserQuery.SESSION_COOKIE, { path: "/" });
  }

  /**
   * The person, when the password is right. An unknown name, a wrong password
   * and a blocked account are the same to the caller, and take as long.
   */
  async login(credentials: { identifier: unknown; password: unknown }) {
    const { identifier, password } = credentials;
    if (typeof identifier !== "string" || typeof password !== "string") {
      return null;
    }
    const _eq = this.isEmailVerified(identifier)
      ? eq(UserTable.email, identifier)
      : eq(UserTable.username, identifier);

    const [user] = await this.select().where(
      and(
        _eq,
        eq(UserTable.active, true),
        gt(UserTable.role, UserRoles.BLOCKED),
      ),
    );
    const match = await this.compare(password, user?.password ?? noPassword);
    return user && match ? this.omitPassword(user as UserModel) : null;
  }

  private buildPasswordChangeHref(token: string, url: string) {
    const href =
      (url.endsWith("/") ? url.substring(0, url.length - 1) : url) +
      this.passwordResetPath +
      `/${token}`;
    return href;
  }

  private sendPasswordResetEmail(
    email: string,
    data: { name: string; href: string; config: SiteConfig },
  ) {
    return SystemEmail.send(email, {
      templateName: "password",
      data,
    });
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

  public async resetPassword(user: UserModel, config: SiteConfig, url: string) {
    const sessionType = VerificationContext.RESET_PASSWORD;
    await UserQuery.invalidateBrowserSessions(user, sessionType);
    const token = await UserQuery.buildUserToken(user, sessionType);
    const href = this.buildPasswordChangeHref(token, url);
    const name = user.name;
    return this.sendPasswordResetEmail(user.email, { href, name, config });
  }
}
