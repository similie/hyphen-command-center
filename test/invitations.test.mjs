import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { appLog, createUser, get, hashOf, mailTo, PASSWORD, post, put, ROLE, setConfig, sql } from "./support/app.mjs";

// Links to choose a password. Inviting someone is in users.test.mjs.
const CHOSEN = "a password they chose";
const address = () => `new-${randomUUID().slice(0, 8)}@example.test`;
const linkIn = (text) => text.match(/\/account\/forgot-password\/([0-9a-f]{16,})/)?.[1];
const choose = (token, password = CHOSEN) => post("/api/v1/users/account/password/change", { token, password });
const signIn = (identifier, password) => post("/api/v1/users/login", { identifier, password });
/** Someone who got an invitation from an earlier version, which made the account first. */
const invitedBefore = async () => {
  const user = await createUser({ reset_password: true });
  const token = randomUUID().replaceAll("-", "");
  await sql`insert into verification_token ${sql({ user_id: user.uid, token: hashOf(token), context: "invitation" })}`;
  return { user, token };
};

test("an earlier invitation works for a week, a reset link for 15 minutes", async () => {
  const age = (uid, minutes) => sql`update verification_token set created_at = now() - make_interval(mins => ${minutes}) where user_id = ${uid} and context <> 'auth'`;
  for (const [minutes, ok] of [[6 * 1440, true], [8 * 1440, false]]) {
    const { user, token } = await invitedBefore();
    await age(user.uid, minutes);
    assert.equal((await choose(token)).json.ok, ok, `${minutes} minutes`);
  }
  const user = await createUser();
  await post("/api/v1/users/account/password/reset", { identifier: user.email });
  const [mail] = await mailTo(user.email);
  await age(user.uid, 20);
  assert.equal((await choose(linkIn(mail.body))).json.ok, false);
});

test("choosing a password ends every other link to choose one", async () => {
  const { user, token } = await invitedBefore();
  await post("/api/v1/users/account/password/reset", { identifier: user.email });
  const reset = linkIn((await mailTo(user.email)).at(-1).body);
  assert.deepEqual((await choose(reset)).json, { ok: true });
  assert.equal((await choose(token, "someone else's choice")).status, 400);
});

test("no password, code or link is kept in the email table or the log", async () => {
  await setConfig({ public_site: true, two_factor_auth: true });
  const secrets = [];
  const people = [];
  // An invitation, a reset link, a sign-in code and a sign-up link.
  const invited = address();
  assert.equal((await post("/api/v1/users", { name: "New Person", email: invited, role: ROLE.VISITOR }, { as: await createUser({ role: ROLE.ADMIN }) })).status, 200);
  people.push([invited, "account"]);
  secrets.push((await mailTo(invited))[0].body.match(/account\/invitation\/([\w-]+)/)[1]);

  const user = await createUser();
  await post("/api/v1/users/account/password/reset", { identifier: user.email });
  secrets.push(linkIn((await mailTo(user.email))[0].body));
  people.push([user.email, "password"]);

  const coded = await createUser();
  assert.equal((await signIn(coded.username, PASSWORD)).status, 200);
  secrets.push((await mailTo(coded.email))[0].body.match(/\b\d{5}\b/)[0]);
  people.push([coded.email, "otp"]);

  const email = address();
  await post("/api/v1/users/account/start", { name: "Someone", email });
  secrets.push((await mailTo(email))[0].body.match(/account\/verify\/([0-9a-f-]{36})/)[1]);
  people.push([email, "verify"]);

  const rows = await sql`select * from email where email in ${sql(people.map(([address]) => address))}`;
  assert.equal(rows.length, 4);
  for (const [address, templateName] of people) {
    const row = rows.find((r) => r.email === address);
    assert.deepEqual([row.content, row.template_props, row.sent, row.error], ["", { templateName }, true, null]);
  }
  const kept = { "email table": JSON.stringify(rows), log: await appLog() };
  for (const secret of secrets) for (const [where, text] of Object.entries(kept)) assert.ok(secret && !text.includes(secret), `${secret} is in the ${where}`);
});

test("a link stops working when the email address is corrected", async () => {
  const { user, token } = await invitedBefore();
  const as = await createUser({ role: ROLE.ADMIN });
  const correct = (values) => put("/api/v1/users", { values, where: { uid: user.uid } }, { as });
  assert.equal((await correct({ name: "Other Name" })).status, 200);
  assert.equal((await get(`/account/forgot-password/${token}`)).status, 200, "another change leaves it alone");
  const email = `right-${user.email}`;
  assert.equal((await correct({ email })).status, 200);
  assert.equal((await choose(token)).status, 400);

  assert.equal((await post(`/api/v1/users/${user.uid}/reset-password`, {}, { as })).json.sent, true);
  const mail = (await mailTo(email, { count: 2 })).find((m) => m.subject === "Choose a new password");
  assert.deepEqual((await choose(linkIn(mail.body))).json, { ok: true });
  assert.equal((await signIn(user.username, CHOSEN)).status, 200);
});
