import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createUser, findUser, get, mailTo, post, ROLE, setConfig, sql } from "./support/app.mjs";

const start = (body, options) => post("/api/v1/users/account/start", body, options);
const complete = (body, options) => post("/api/v1/users/account/complete", body, options);
const newEmail = () => `new-${randomUUID().slice(0, 8)}@example.test`;
const registration = async (values = {}) =>
  (await sql`insert into registration ${sql({ name: "New Person", email: newEmail(), verified: true, ...values })} returning *`)[0];
const details = (uid, values = {}) => ({ uid, name: "New Person", username: `new-${uid.slice(0, 8)}`, password: "a long password", ...values });
const byEmail = async (email) => (await sql`select * from "user" where email = ${email}`)[0];

test("with the public site off, nobody can start an account", async () => {
  await setConfig({ public_site: false });
  const email = newEmail();
  for (const options of [{}, { cookies: { sitename: "Other" } }]) assert.equal((await start({ name: "A", email }, options)).status, 403);
  assert.equal((await sql`select 1 from registration where email = ${email}`).length, 0);
  assert.equal((await mailTo(email, { wait: 300 })).length, 0);
});

test("with the public site on, the emailed link leads to an account that works", async () => {
  await setConfig({ public_site: true, default_role: ROLE.VISITOR });
  const email = newEmail();
  assert.deepEqual((await start({ name: "New Person", email })).json, { ok: true });
  const [mail] = await mailTo(email);
  const [{ uid }] = await sql`select uid from registration where email = ${email}`;
  assert.match(mail.body, new RegExp(`/account/verify/${uid}`));

  assert.equal((await complete(details(uid))).status, 401, "the link has not been opened yet");
  assert.match((await get(`/api/v1/users/account/verify/${uid}`)).location, new RegExp(`/account/signup\\?uid=${uid}`));

  const res = await complete(details(uid));
  assert.equal(res.status, 200);
  assert.ok(res.cookies.e_ses_val);
  const signIn = await post("/api/v1/users/login", { identifier: email, password: "a long password" });
  assert.equal(signIn.status, 200);
  assert.equal(signIn.json.user.role, ROLE.VISITOR);
});

for (const [setting, expected] of [
  [ROLE.BLOCKED, ROLE.BLOCKED],
  [ROLE.GUEST, ROLE.GUEST],
  [ROLE.VISITOR, ROLE.VISITOR],
  [ROLE.MANAGER, ROLE.VISITOR],
  [ROLE.USER_MANAGER, ROLE.VISITOR],
  [ROLE.ADMIN, ROLE.VISITOR],
  [null, ROLE.GUEST],
]) {
  test(`with the default role set to ${setting}, a sign-up asking for role 5 gets ${expected}`, async () => {
    await setConfig({ public_site: true, default_role: setting });
    const reg = await registration();
    await complete(details(reg.uid, { role: 5 }));
    assert.equal((await byEmail(reg.email)).role, expected);
  });
}

test("a sign-up decides only its own name, username, password and profile", async () => {
  await setConfig({ public_site: true, default_role: ROLE.VISITOR });
  const reg = await registration();
  const res = await complete(
    details(reg.uid, { email: "someone-else@example.test", registered: true, applicationComplete: true, resetPassword: true, optOut: true, bio: "Hello", phone: "+67012345" }),
  );
  assert.equal(res.status, 200);
  const user = await findUser(reg.uid);
  assert.equal(user.email, reg.email);
  assert.equal(user.registered, false);
  assert.equal(user.application_complete, false);
  assert.equal(user.reset_password, false);
  assert.equal(user.opt_out, false);
  assert.equal(user.bio, "Hello");
  assert.equal(user.phone, "+67012345");
});

test("a registration works once, even when sent many times at the same moment", async () => {
  await setConfig({ public_site: true, default_role: ROLE.VISITOR });
  const reg = await registration();
  const all = await Promise.all(Array.from({ length: 6 }, (_, i) => complete(details(reg.uid, { username: `race-${i}-${reg.uid.slice(0, 8)}` }))));
  assert.equal(all.filter((r) => r.status === 200).length, 1);
  assert.equal((await complete(details(reg.uid, { username: "again-again" }))).status, 401);
  assert.equal((await sql`select 1 from "user" where email = ${reg.email}`).length, 1);
});

test("unverified, used and made-up registrations are refused", async () => {
  const unverified = await registration({ verified: false });
  const used = await registration({ active: false });
  for (const uid of [unverified.uid, used.uid, randomUUID(), "not-an-id", { like: "" }, null]) {
    const res = await complete({ ...details(randomUUID()), uid });
    assert.equal(res.status, 401, JSON.stringify(uid));
    assert.equal(res.cookies.e_ses_val, undefined);
  }
  const admin = await createUser({ role: ROLE.ADMIN });
  assert.equal((await complete(details(randomUUID(), { email: newEmail(), role: 5 }), { as: admin })).status, 401);
});

test("a taken username or a weak password is refused, and the link still works after", async () => {
  await setConfig({ public_site: true, default_role: ROLE.VISITOR });
  const other = await createUser();
  const reg = await registration();
  for (const values of [{ username: other.username }, { password: "short" }, { password: null }, { username: "" }, { name: { a: 1 } }])
    assert.equal((await complete(details(reg.uid, values))).status, 400, JSON.stringify(values));
  assert.equal((await complete(details(reg.uid))).status, 200);
});

test("asking again never hands out the registration, it sends the email again", async () => {
  await setConfig({ public_site: true });
  const reg = await registration({ verified: false, email_sent: new Date(Date.now() - 2 * 3600_000) });
  const res = await start({ name: "Somebody else", email: reg.email });
  assert.doesNotMatch(res.text, new RegExp(reg.uid));
  assert.deepEqual(res.json, { ok: true });
  assert.equal((await mailTo(reg.email)).length, 1);

  const soon = await start({ name: "Somebody else", email: reg.email });
  assert.deepEqual([soon.status, soon.json], [200, { ok: true }]);
  assert.equal((await mailTo(reg.email, { count: 2, wait: 500 })).length, 1, "not more than one an hour");
});

test("only the owner of an address hears that it has an account already", async () => {
  await setConfig({ public_site: true });
  const user = await createUser();
  const fresh = await start({ name: "A", email: newEmail() });
  for (let i = 0; i < 2; i++) {
    const known = await start({ name: "A", email: user.email });
    assert.deepEqual([known.status, known.text], [fresh.status, fresh.text]);
  }
  const mails = await mailTo(user.email, { count: 2, wait: 500 });
  assert.deepEqual(mails.map((m) => m.subject), ["You have an account already"]);
  assert.match(mails[0].body, /\/signin/);
  assert.equal((await sql`select 1 from registration where email = ${user.email}`).length, 0);
  for (const email of [["a@example.test"], { like: "@" }, "nope"]) assert.equal((await start({ name: "A", email })).status, 403);
});
