import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PASSWORD, ROLE, appLog, createUser, del, findUser, get, mailTo, post, put, setConfig, sql } from "./support/app.mjs";

const CHOSEN = "a password they chose";
const newPerson = (values = {}) => {
  const tag = randomUUID().slice(0, 8);
  return { name: "New Person", email: `new-${tag}@example.test`, username: `new-${tag}`, role: ROLE.VISITOR, ...values };
};
const add = async (values, role = ROLE.ADMIN) => {
  const person = newPerson(values);
  const res = await post("/api/v1/users", person, { as: await createUser({ role }) });
  return { person, res };
};
const linkIn = (text) => text.match(/\/account\/forgot-password\/([0-9a-f]{16,})/)?.[1];
const choose = (token, password = CHOSEN) => post("/api/v1/users/account/password/change", { token, password });
const signIn = (identifier, password) => post("/api/v1/users/login", { identifier, password });

test("a new person gets a link to choose their own password", async () => {
  const typed = "typed by the admin";
  const { person, res } = await add({ password: typed });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.email, person.email);
  assert.equal(res.json.invited, true);

  const [mail] = await mailTo(person.email);
  assert.match(mail.body, new RegExp(person.username));
  const token = linkIn(mail.body);
  assert.ok(token, mail.body);
  for (const text of [mail.body, res.text]) assert.doesNotMatch(text, new RegExp(typed));
  assert.doesNotMatch(res.text, new RegExp(token), "the admin's browser doesn't need the link");

  assert.equal((await signIn(person.username, typed)).status, 401);
  assert.equal((await get(`/account/forgot-password/${token}`)).status, 200);
  assert.deepEqual((await choose(token)).json, { ok: true });
  assert.equal((await signIn(person.username, CHOSEN)).status, 200);
  assert.equal((await findUser(res.json.uid)).reset_password, false);
  assert.equal((await choose(token, "chosen a second time")).status, 400);
});

test("an invitation works for a week, a reset link for 15 minutes", async () => {
  const age = (uid, minutes) => sql`update verification_token set created_at = now() - make_interval(mins => ${minutes}) where user_id = ${uid} and context <> 'auth'`;
  for (const [minutes, ok] of [[6 * 1440, true], [8 * 1440, false]]) {
    const { person, res } = await add();
    const [mail] = await mailTo(person.email);
    await age(res.json.uid, minutes);
    assert.equal((await choose(linkIn(mail.body))).json.ok, ok, `${minutes} minutes`);
  }
  const user = await createUser();
  await post("/api/v1/users/account/password/reset", { identifier: user.email });
  const [mail] = await mailTo(user.email);
  await age(user.uid, 20);
  assert.equal((await choose(linkIn(mail.body))).json.ok, false);
});

test("choosing a password ends every other link to choose one", async () => {
  const { person } = await add();
  const invite = linkIn((await mailTo(person.email))[0].body);
  await post("/api/v1/users/account/password/reset", { identifier: person.email });
  const reset = linkIn((await mailTo(person.email)).at(-1).body);
  assert.notEqual(invite, reset);
  assert.deepEqual((await choose(reset)).json, { ok: true });
  assert.equal((await choose(invite, "someone else's choice")).status, 400);
});

test("no password, code or link is kept in the email table or the log", async () => {
  await setConfig({ public_site: true, two_factor_auth: true });
  const secrets = [];
  const people = [];
  // An invitation, a reset link, a sign-in code and a sign-up link.
  const { person } = await add({ password: "typed by the admin" });
  people.push([person.email, "account"]);
  secrets.push("typed by the admin", linkIn((await mailTo(person.email))[0].body));

  const user = await createUser();
  await post("/api/v1/users/account/password/reset", { identifier: user.email });
  secrets.push(linkIn((await mailTo(user.email))[0].body));
  people.push([user.email, "password"]);

  const coded = await createUser();
  assert.equal((await signIn(coded.username, PASSWORD)).status, 200);
  secrets.push((await mailTo(coded.email))[0].body.match(/\b\d{5}\b/)[0]);
  people.push([coded.email, "otp"]);

  const email = newPerson().email;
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

test("when the email can't be sent, an admin gets the link to pass on", async () => {
  const address = () => `undeliverable-${randomUUID().slice(0, 8)}@example.test`;
  const { person, res } = await add({ email: address() });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.invited, false);
  assert.deepEqual((await choose(linkIn(res.json.link))).json, { ok: true });
  assert.equal((await signIn(person.username, CHOSEN)).status, 200);
  // Signing in may have sent a code to the same address.
  const [row] = await sql`select * from email where email = ${person.email} and template_props->>'templateName' = 'account'`;
  assert.equal(row.sent, false);
  assert.ok(row.error);

  const manager = await add({ email: address() }, ROLE.USER_MANAGER);
  assert.equal(manager.res.json.invited, false);
  assert.equal(manager.res.json.link, undefined);
});

test("someone who was invited can be removed again", async () => {
  const { res } = await add();
  assert.equal((await del("/api/v1/users", { uid: res.json.uid }, { as: await createUser({ role: ROLE.ADMIN }) })).status, 200);
  assert.equal(await findUser(res.json.uid), undefined);
});

test("a new account needs a name, a free username and a free email address", async () => {
  const { person, res } = await add();
  assert.equal(res.status, 200);
  for (const [values, status] of [
    [{ name: "" }, 400], [{ email: "nonsense" }, 400], [{ username: { like: "" } }, 400], [{ role: 6 }, 400], [{ role: -1 }, 400], [{ role: "5" }, 400],
    [{ username: person.username }, 409], [{ email: person.email }, 409],
  ]) assert.equal((await add(values)).res.status, status, JSON.stringify(values));
});

test("a link stops working when the email address is corrected", async () => {
  const { person, res } = await add({ role: ROLE.USER_MANAGER });
  const token = linkIn((await mailTo(person.email))[0].body);
  const as = await createUser({ role: ROLE.ADMIN });
  const uid = res.json.uid;
  assert.equal((await put("/api/v1/users", { values: { name: "Other Name" }, where: { uid } }, { as })).status, 200);
  assert.equal((await get(`/account/forgot-password/${token}`)).status, 200, "another change leaves it alone");
  const email = `right-${person.email}`;
  assert.equal((await put("/api/v1/users", { values: { email }, where: { uid } }, { as })).status, 200);
  assert.equal((await choose(token)).status, 400);
  assert.equal((await signIn(person.username, CHOSEN)).status, 401);

  assert.equal((await post(`/api/v1/users/${uid}/reset-password`, {}, { as })).json.sent, true);
  assert.deepEqual((await choose(linkIn((await mailTo(email))[0].body))).json, { ok: true });
});
