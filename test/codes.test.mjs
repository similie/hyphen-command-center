import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { PASSWORD, ROLE, createUser, get, mailTo, patch, post, redis, setConfig, sql, tokenFor } from "./support/app.mjs";
import { otpValueGen } from "../src/lib/utils/security.ts";

const STEP = "s-sign-in-step";
const TRUSTED = "s-trusted-browser";
const signIn = (user, { password = PASSWORD, ...options } = {}) => post("/api/v1/users/login", { identifier: user.username, password }, options);
const enter = (code, cookies, headers) => post("/api/v1/users/account/otp/verify", { code }, { cookies, headers });
const codesFor = async (user, count = 1) => {
  for (let i = 0; i < 50; i++) {
    const codes = (await mailTo(user.email)).filter((m) => /sign-in code/.test(m.subject)).map((m) => m.body.match(/\b\d{5}\b/)[0]);
    if (codes.length >= count) return codes;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("no code came");
};
const withCode = async (user) => {
  const { cookies } = await signIn(user);
  return enter((await codesFor(user)).at(-1), cookies);
};
const wrong = (code) => String(10000 + ((Number(code) - 10000 + 1) % 90000));
const works = async (user, session) => {
  const cookies = { e_ses_val: session };
  const all = await Promise.all([get("/about", { cookies }), get(`/api/v1/users/${user.uid}`, { cookies })]);
  return all.map((r) => r.status);
};

beforeEach(() => setConfig({ two_factor_auth: true, public_site: true }));

test("the right password alone opens nothing", async () => {
  const user = await createUser({ role: ROLE.ADMIN });
  const res = await signIn(user);
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { success: false, code: true });
  assert.deepEqual(Object.keys(res.cookies), [STEP]);
  assert.match(res.setCookie[0], /HttpOnly/i);
  const step = res.cookies[STEP];

  for (const cookies of [{ [STEP]: step }, { e_ses_val: step }, { e_ses_val: step, [TRUSTED]: step }, { [TRUSTED]: step }]) {
    for (const path of ["/about", "/users", "/admin/settings"]) assert.equal((await get(path, { cookies })).location, "/signin", path);
    for (const path of ["/api/v1/users/people?list=people", `/api/v1/users/${user.uid}`]) assert.equal((await get(path, { cookies })).status, 401, path);
    for (const path of ["session", "tap"]) assert.deepEqual((await get(`/api/v1/users/${path}`, { cookies })).json, { ok: false });
    assert.equal((await patch(`/api/v1/users/${user.uid}/reset-password`, { password: "another long password" }, { cookies })).status, 401);
  }
  assert.equal((await post("/api/v1/users/account/password/change", { token: step, password: "another long password" })).status, 400);
  assert.equal((await signIn(user, { cookies: { [TRUSTED]: step } })).cookies.e_ses_val, undefined);
});

test("the emailed code opens a session, once", async () => {
  const user = await createUser();
  const { cookies } = await signIn(user);
  const [code] = await codesFor(user);
  const [stored] = await sql`select otp from otp where user_id = ${user.uid}`;
  assert.match(stored.otp, /^\$2/);
  const res = await enter(code, cookies);
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(res.json, { otp: true });
  assert.deepEqual(await works(user, res.cookies.e_ses_val), [200, 200]);
  assert.ok(res.cookies[TRUSTED]);
  assert.equal((await enter(code, cookies)).status, 401);
  assert.equal((await enter(code, {})).status, 401);

  const again = await createUser();
  const step = (await signIn(again)).cookies;
  const [once] = await codesFor(again);
  const all = await Promise.all(Array.from({ length: 4 }, () => enter(once, step)));
  assert.equal(all.filter((r) => r.cookies.e_ses_val).length, 1, "sent four times at the same moment");
});

test("a code is for one person", async () => {
  const [one, two] = [await createUser(), await createUser()];
  await signIn(one);
  const step = (await signIn(two)).cookies;
  await codesFor(two);
  const [code] = await codesFor(one);
  assert.equal((await enter(code, step)).cookies.e_ses_val, undefined);
});

test("only a browser that really passed the code skips it", async () => {
  const user = await createUser();
  const other = await createUser();
  const trusted = (await withCode(user)).cookies[TRUSTED];
  const asked = async (value) => {
    const res = await signIn(user, { cookies: { [TRUSTED]: value } });
    return res.cookies.e_ses_val === undefined;
  };
  await post("/api/v1/users/account/password/reset", { identifier: user.email });
  const [{ token: reset }] = await sql`select token from verification_token where user_id = ${user.uid} and context = 'password'`;
  for (const value of ["true", "1", randomBytes(16).toString("hex"), (await withCode(other)).cookies[TRUSTED], reset]) assert.ok(await asked(value), value);

  const res = await signIn(user, { cookies: { [TRUSTED]: trusted } });
  assert.deepEqual(await works(user, res.cookies.e_ses_val), [200, 200]);
  const renewed = res.cookies[TRUSTED];
  await sql`update verification_token set created_at = now() - interval '8 days' where token = ${renewed}`;
  assert.ok(await asked(renewed), "a week has passed");

  const again = await createUser();
  const first = (await withCode(again)).cookies;
  const next = (await signIn(again, { cookies: { [TRUSTED]: first[TRUSTED] } })).cookies;
  assert.deepEqual(await works(again, next.e_ses_val), [200, 200], "it skips the code");
  assert.equal((await post("/api/v1/users/logout", {}, { cookies: next })).status, 200);
  assert.deepEqual((await signIn(again, { cookies: { [TRUSTED]: next[TRUSTED] } })).json, { success: false, code: true }, "not after signing out");
});

test("a code ends after 5 wrong tries, and a new one works", async () => {
  for (const together of [false, true]) {
    const user = await createUser();
    const { cookies } = await signIn(user);
    const [code] = await codesFor(user);
    const attempts = Array.from({ length: together ? 12 : 5 }, () => () => enter(wrong(code), cookies));
    if (together) await Promise.all(attempts.map((f) => f()));
    else for (const attempt of attempts) assert.equal((await attempt()).status, 403);
    assert.equal((await enter(code, cookies)).cookies.e_ses_val, undefined, "the right code still worked");

    await sql`update otp set created_at = now() - interval '2 minutes' where user_id = ${user.uid}`;
    assert.equal((await post("/api/v1/users/account/otp/resend", {}, { cookies })).status, 200);
    const fresh = (await codesFor(user, 2)).at(-1);
    if (!together) assert.ok((await enter(fresh, cookies)).cookies.e_ses_val);
  }
});

test("someone blocked between the password and the code stays out", async () => {
  const user = await createUser();
  const { cookies } = await signIn(user);
  const [code] = await codesFor(user);
  await sql`update "user" set role = 0 where uid = ${user.uid}`;
  assert.equal((await enter(code, cookies)).cookies.e_ses_val, undefined);
});

test("a session made without a code ends when the site starts asking for one", async () => {
  await setConfig({ two_factor_auth: false });
  const user = await createUser();
  const { e_ses_val } = (await signIn(user)).cookies;
  assert.deepEqual(await works(user, e_ses_val), [200, 200]);
  await setConfig({ two_factor_auth: true });
  assert.deepEqual(await works(user, e_ses_val), [303, 401]);
  assert.deepEqual(await works(user, tokenFor(user, {}, { code: undefined })), [303, 401]);
});

test("changing your password or profile keeps a session that passed the code", async () => {
  const user = await createUser();
  const { cookies } = await withCode(user);
  const renamed = await patch(`/api/v1/users/${user.uid}/profile`, { name: "New" }, { cookies });
  assert.deepEqual(await works(user, renamed.cookies.e_ses_val), [200, 200]);
  const changed = await patch(`/api/v1/users/${user.uid}/reset-password`, { password: "another long password", current: PASSWORD }, { cookies });
  assert.deepEqual(await works(user, changed.cookies.e_ses_val), [200, 200]);
});

test("codes can't be predicted", () => {
  const random = Math.random;
  Math.random = () => 0.5;
  try {
    const codes = Array.from({ length: 200 }, () => otpValueGen());
    assert.ok(new Set(codes).size > 150);
    assert.ok(codes.every((c) => /^[1-9]\d{4}$/.test(c)));
  } finally {
    Math.random = random;
  }
});

// Limits. The counters are filled in directly, so this doesn't take minutes.
const fill = (action, kind, value, count) => redis.set(`tries:${action}:${kind}:${value}`, count, { EX: 60 });
const from = (address) => ({ headers: { "x-forwarded-for": address } });

for (const two_factor_auth of [true, false])
  test(`guessing one account's password stops, for strangers only (two-factor ${two_factor_auth})`, async () => {
    await setConfig({ two_factor_auth });
    const [user, other] = [await createUser(), await createUser()];
    const browser = async (who) => (two_factor_auth ? await withCode(who) : await signIn(who)).cookies;
    const { e_ses_val, ...own } = await browser(user);
    const { e_ses_val: _, ...others } = await browser(other);
    for (const cookie of Object.keys(own)) assert.notEqual(own[cookie], e_ses_val);
    await fill("sign-in", "account", user.username, 20);
    const limited = await signIn(user);
    assert.equal(limited.status, 429);
    assert.deepEqual(limited.json, { success: false, limited: true });
    assert.equal((await signIn(user, { cookies: others })).status, 429, "somebody else's browser");
    for (const [name, value] of Object.entries(own)) for (const path of ["/about", "/users"]) assert.equal((await get(path, { cookies: { e_ses_val: value, [name]: value } })).location, "/signin", `${name} is not a session`);
    assert.ok((await signIn(user, { cookies: own })).cookies.e_ses_val, "their own browser still gets in");
    // It doesn't give a thief of that browser endless tries either.
    await fill("sign-in", "account", user.username, 20);
    const statuses = [];
    for (let i = 0; i < 22; i++) statuses.push((await signIn(user, { password: "wrong", cookies: own })).status);
    assert.deepEqual([statuses[0], statuses.at(-1)], [401, 429]);
    assert.equal((await signIn(await createUser())).status, 200, "other people aren't affected");
  });

test("a browser that signed in before still has to enter the code", async () => {
  await setConfig({ two_factor_auth: false });
  const user = await createUser();
  const { e_ses_val, ...own } = (await signIn(user)).cookies;
  await setConfig({ two_factor_auth: true });
  assert.deepEqual((await signIn(user, { cookies: own })).json, { success: false, code: true });
});

test("signing in twice at the same moment still lets the code work", async () => {
  for (let round = 0; round < 3; round++) {
    const user = await createUser();
    const both = await Promise.all([signIn(user), signIn(user)]);
    const codes = await codesFor(user, 2);
    const step = both[0].cookies;
    const answers = [];
    for (const code of codes) answers.push((await enter(code, step)).status);
    assert.ok(answers.includes(200) && !answers.includes(500), String(answers));
    assert.equal((await enter(codes[0], both[1].cookies)).status + (await enter(codes[1], both[1].cookies)).status, 806, "no code works again");
  }
});

test("signing in correctly never uses up tries", async () => {
  await setConfig({ two_factor_auth: false });
  const user = await createUser();
  const address = "198.51.100.7";
  await fill("sign-in", "address", address, 99);
  for (let i = 0; i < 3; i++) assert.equal((await signIn(user, from(address))).status, 200);
});

test("one address can't try many accounts, and can't hide behind a made-up header", async () => {
  const address = "203.0.113.9";
  await fill("sign-in", "address", address, 100);
  const user = await createUser();
  for (const header of [address, `8.8.8.8, ${address}`, `${address}, 172.18.0.1`, `${address}, ::ffff:10.0.0.3`]) assert.equal((await signIn(user, from(header))).status, 429, header);
  assert.equal((await signIn(user, from("203.0.113.10"))).status, 200);
  assert.equal((await signIn(user, from(`${address}, 203.0.113.10`))).status, 200, "the real sender is the last public address");
  // Without a public address everyone would share one counter, so there is none.
  await fill("sign-in", "address", "172.18.0.1", 100);
  await fill("sign-in", "address", "127.0.0.1", 100);
  assert.equal((await signIn(user, from("172.18.0.1"))).status, 200);
  assert.equal((await signIn(user)).status, 200);
});

test("codes, sign-ups and reset links are limited too", async () => {
  const address = "203.0.113.77";
  for (const action of ["code", "sign-up", "reset"]) await fill(action, "address", address, 100);
  const user = await createUser();
  const { cookies } = await signIn(user);
  const [code] = await codesFor(user);
  const reset = (who, options) => post("/api/v1/users/account/password/reset", { identifier: who.email }, options);
  const start = (email, options) => post("/api/v1/users/account/start", { name: "New", email }, options);
  const email = () => `new-${randomUUID().slice(0, 8)}@example.test`;
  assert.equal((await enter(code, cookies, from(address).headers)).status, 429);
  assert.equal((await reset(user, from(address))).status, 429);
  assert.equal((await start(email(), from(address))).status, 429);

  await fill("code", "account", user.uid, 10);
  assert.equal((await enter(code, cookies)).status, 429);
  await fill("send-code", "account", user.uid, 10);
  assert.equal((await signIn(user)).status, 429);
  const other = await createUser();
  await fill("reset", "account", other.email, 5);
  assert.equal((await reset(other)).status, 429);
  const busy = email();
  await fill("sign-up", "account", busy, 5);
  assert.equal((await start(busy)).status, 429);
  await fill("sign-in", "account", other.uid, 20);
  assert.equal((await patch(`/api/v1/users/${other.uid}/reset-password`, { password: "another long password", current: PASSWORD }, { as: other })).status, 429);
});

test("a counter always runs out", async () => {
  const user = await createUser();
  await signIn(user, { password: "wrong", ...from("203.0.113.200") });
  const keys = await redis.keys("tries:*");
  assert.ok(keys.length > 1);
  // -1 means it stays forever. An old one may just have run out, that is -2.
  for (const key of keys) assert.notEqual(await redis.ttl(key), -1, key);
});
