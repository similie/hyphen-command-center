import { test } from "node:test";
import assert from "node:assert/strict";
import { PASSWORD, ROLE, createUser, findUser, get, mailTo, post, put, setConfig, sql } from "./support/app.mjs";

await get("/signin");

const address = () => `d-${Math.random().toString(36).slice(2, 10)}@example.test`;
const change = (as, { uid }, values) => put("/api/v1/users", { values, where: { uid } }, { as });
const signIn = (identifier, options) => post("/api/v1/users/login", { identifier, password: PASSWORD }, options);
const subjects = async (to, options) => (await mailTo(to, options)).map((m) => m.subject);

test("a user manager changes someone's email address, and both addresses hear about it", async () => {
  await setConfig({ two_factor_auth: false });
  const manager = await createUser({ role: ROLE.USER_MANAGER, name: "Pia People" });
  const user = await createUser({ role: ROLE.MANAGER });
  const email = address();
  const res = await change(manager, user, { email });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json[0].told, true);
  assert.equal((await findUser(user.uid)).email, email);

  const [old] = await mailTo(user.email);
  assert.equal(old.subject, "Your email address was changed");
  assert.match(old.body, /Pia People/);
  assert.ok(!old.body.includes(email), "the old mailbox may be someone else's now");
  const [now] = await mailTo(email);
  assert.equal(now.subject, "Your account was changed");
  assert.match(now.body, /Pia People/);
  assert.match(now.body, /\/signin/);
  assert.equal((await signIn(email)).status, 200, "with the same password");
  assert.equal((await signIn(user.email)).status, 401);
});

test("somebody whose username changes hears what it is now", async () => {
  const [admin, user] = [await createUser({ role: ROLE.ADMIN }), await createUser()];
  const username = `new.${user.username}`;
  assert.equal((await change(admin, user, { username })).json[0].told, true);
  const [mail, ...more] = await mailTo(user.email);
  assert.equal(more.length, 0);
  assert.equal(mail.subject, "Your account was changed");
  assert.ok(mail.body.includes(username));
});

test("nobody is told when nothing they need changes", async () => {
  const [admin, user] = [await createUser({ role: ROLE.ADMIN }), await createUser()];
  const res = await change(admin, user, { name: "Typed Right", email: user.email, username: user.username });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json[0].told, undefined);
  assert.deepEqual(await subjects(user.email, { wait: 500 }), []);
});

test("people who can't sign in don't get these emails", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  for (const values of [{ role: ROLE.BLOCKED }, { role: ROLE.GUEST }, { active: false }]) {
    const [user, email] = [await createUser(values), address()];
    assert.equal((await change(admin, user, { email })).status, 200);
    assert.equal((await findUser(user.uid)).email, email);
    assert.deepEqual([await subjects(user.email, { wait: 300 }), await subjects(email, { wait: 100 })], [[], []]);
  }
});

test("someone who changes their own address hears it at the old one", async () => {
  const manager = await createUser({ role: ROLE.USER_MANAGER });
  const email = address();
  assert.equal((await change(manager, manager, { email })).status, 200);
  assert.deepEqual(await subjects(manager.email), ["Your email address was changed"]);
  assert.deepEqual(await subjects(email), ["Your account was changed"]);
});

test("what was sent to the old address stops working", async () => {
  await setConfig({ two_factor_auth: true });
  const [admin, user] = [await createUser({ role: ROLE.ADMIN }), await createUser()];
  const { cookies } = await signIn(user.username);
  const code = (await mailTo(user.email))[0].subject.match(/\d{4,}/)[0];
  await sql`insert into verification_token (user_id, token, context, valid) values (${user.uid}, ${user.uid + 'a'}, 'password', true), (${user.uid}, ${user.uid + 'b'}, 'not-me', true)`;
  assert.equal((await change(admin, user, { email: address() })).status, 200);
  assert.equal((await post("/api/v1/users/account/otp/verify", { code }, { cookies })).status, 403, "the code");
  assert.equal((await sql`select count(*)::int n from verification_token where user_id = ${user.uid} and valid`)[0].n, 0, "the links");
  await setConfig({ two_factor_auth: false });
});

test("capitals in an address don't make another one", async () => {
  await setConfig({ two_factor_auth: false });
  const [admin, user, other] = [await createUser({ role: ROLE.ADMIN }), await createUser(), await createUser()];
  assert.equal((await change(admin, user, { email: other.email.toUpperCase() })).status, 409);
  const email = address();
  assert.equal((await change(admin, user, { email: ` ${email.toUpperCase()} ` })).status, 200);
  assert.equal((await findUser(user.uid)).email, email);
  assert.equal((await signIn(email)).status, 200);
});

test("a change that arrived is kept when the email fails", async () => {
  const [admin, user] = [await createUser({ role: ROLE.ADMIN }), await createUser()];
  const email = `undeliverable-${address()}`;
  const res = await change(admin, user, { email });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json[0].told, false);
  assert.equal((await findUser(user.uid)).email, email);
});
