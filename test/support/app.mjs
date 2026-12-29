// Helpers for talking to the running test app.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { after } from "node:test";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import postgres from "postgres";
import { createClient } from "redis";

if (!process.env.HYPHEN_TEST_STACK) throw new Error("Run these with: node test/run.mjs");
export const stack = JSON.parse(process.env.HYPHEN_TEST_STACK);

export const sql = postgres(stack.database, { max: 2, onnotice: () => {} });
export const redis = await createClient({ url: stack.redis }).connect();
after(async () => {
  await setConfig({ public_site: false, two_factor_auth: false, default_role: 1, application_url: "http://localhost:5173" });
  await sql.end();
  await redis.quit();
});

export const ROLE = { BLOCKED: 0, GUEST: 1, VISITOR: 2, MANAGER: 3, USER_MANAGER: 4, ADMIN: 5 };
export const PASSWORD = "correct horse battery";
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

/** Sends a request. `as` is a user from createUser, a token, or left out for a stranger. */
export const request = async (method, path, { body, as, cookies = {}, headers = {} } = {}) => {
  const jar = { ...cookies };
  if (as) jar.e_ses_val = typeof as === "string" ? as : tokenFor(as);
  const cookie = Object.entries(jar).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; ");
  const res = await fetch(stack.app + path, {
    method,
    redirect: "manual",
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(cookie ? { cookie } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {}
  const set = Object.fromEntries(
    res.headers.getSetCookie().map((c) => {
      const [pair] = c.split(";");
      const at = pair.indexOf("=");
      return [pair.slice(0, at), decodeURIComponent(pair.slice(at + 1))];
    }),
  );
  return { status: res.status, json, text, cookies: set, location: res.headers.get("location"), setCookie: res.headers.getSetCookie() };
};
export const get = (path, options) => request("GET", path, options);
export const post = (path, body, options) => request("POST", path, { body, ...options });
export const put = (path, body, options) => request("PUT", path, { body, ...options });
export const patch = (path, body, options) => request("PATCH", path, { body, ...options });
export const del = (path, body, options) => request("DELETE", path, { body, ...options });

/** Adds a person straight to the database. Their password is PASSWORD. */
export const createUser = async (values = {}) => {
  const tag = randomBytes(5).toString("hex");
  const row = {
    uid: randomUUID(),
    name: `Test ${tag}`,
    email: `t-${tag}@example.test`,
    username: `test-${tag}`,
    password: passwordHash,
    reset_password: false,
    active: true,
    role: ROLE.VISITOR,
    ...values,
  };
  return unseen(await sql`insert into "user" ${sql(row)} returning *`);
};
/** Without when they were last seen, which any request of theirs can change. */
const unseen = ([user]) => {
  if (!user) return undefined;
  const { last_seen_at, ...rest } = user;
  return rest;
};
export const findUser = async (uid) => unseen(await sql`select * from "user" where uid = ${uid}`);

/** The session the app itself would have issued for this person. */
export const tokenFor = ({ password, ...user }, options = {}, claims = {}) =>
  jwt.sign(JSON.parse(JSON.stringify({ uid: user.uid, user, code: true, ...claims })), stack.secret, { expiresIn: "1h", algorithm: "HS256", ...options });

/** Changes site settings the way an admin would, for the rest of the test. */
export const setConfig = async (values) => {
  await sql`update config set ${sql(values)} where key = 'Similie'`;
  await redis.del("siteConfig:Similie");
};

/** Waits until there are `count` emails, or for `wait` ms, and gives what came. */
export const mailTo = async (address, { wait = 5000, count = 1 } = {}) => {
  const end = Date.now() + wait;
  for (;;) {
    const all = await fetch(stack.mailbox).then((r) => r.json());
    const mine = all.filter((m) => m.to?.includes(address));
    if (mine.length >= count || Date.now() > end) return mine;
    await new Promise((r) => setTimeout(r, 100));
  }
};
/** The secret in the last link of this kind that was emailed to an address. */
export const linkTo = async (address, kind, options) =>
  (await mailTo(address, options)).flatMap((m) => m.body.match(new RegExp(`/account/${kind}/([\\w-]+)`))?.[1] ?? []).at(-1);
/** How the database keeps the secret of a link. */
export const hashOf = (secret) => createHash("sha256").update(secret).digest("hex");
export const appLog = async () => (await fetch(`${stack.mailbox}/log`).then((r) => r.json())).join("");
