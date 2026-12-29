import assert from "node:assert/strict";
import { test } from "node:test";
import { ROLE, PASSWORD, createUser, findUser, get, mailTo, patch, post, put, setConfig, sql } from "./support/app.mjs";

const NEW = "a brand new password";
const signIn = (user, password = PASSWORD) => post("/api/v1/users/login", { identifier: user.username, password });
const NOT_ME = /\/account\/not-me\/([0-9a-z-]+)/i;
const notMe = (token) => post("/api/v1/users/account/password/not-me", { token });
const tokensOf = (user, context) => sql`select token, valid from verification_token where user_id = ${user.uid} and context = ${context} order by created_at`;

/** One of each email, sent by the real flows. */
const everyEmail = async () => {
  await setConfig({ two_factor_auth: true, public_site: true });
  const admin = await createUser({ role: ROLE.ADMIN, name: "Ana Admin" });
  const tag = admin.username;
  const invited = { name: `<img src=x onerror=alert(1)>`, username: `inv-${tag}`, email: `inv-${tag}@example.test`, role: ROLE.MANAGER };
  assert.equal((await post("/api/v1/users", invited, { as: admin })).status, 200);
  const joining = `join-${tag}@example.test`;
  assert.equal((await post("/api/v1/users/account/start", { name: "Buy at http://spam.test", email: joining })).status, 200);
  const user = await createUser();
  assert.deepEqual((await signIn(user)).json, { success: false, code: true });
  const [code] = await mailTo(user.email);
  const forgetful = await createUser();
  await post("/api/v1/users/account/password/reset", { identifier: forgetful.email });
  await setConfig({ two_factor_auth: false });
  const guest = await createUser({ role: ROLE.GUEST });
  assert.equal((await put("/api/v1/users", { values: { role: ROLE.VISITOR }, where: { uid: guest.uid } }, { as: admin })).status, 200);
  const careful = await createUser();
  assert.equal((await patch(`/api/v1/users/${careful.uid}/reset-password`, { password: NEW, current: PASSWORD }, { as: careful })).status, 200);
  const first = async (address) => (await mailTo(address))[0];
  return {
    invitation: await first(invited.email),
    confirm: await first(joining),
    code,
    reset: await first(forgetful.email),
    changed: await first(careful.email),
    approved: await first(guest.email),
  };
};

test("every email is tables and inline styles, without images or passwords", async () => {
  const mails = await everyEmail();
  for (const [name, mail] of Object.entries(mails)) {
    assert.ok(mail, `${name} was not sent`);
    const { body } = mail;
    const [plain] = body.split("<!DOCTYPE");
    assert.ok(plain.length > 80 && !plain.includes("<"), `${name} has a plain version`);
    assert.match(body, /<table role="presentation"/, name);
    assert.doesNotMatch(body, /<(img|svg|style|link|script|video|iframe)\b|url\(|background-image/i, name);
    assert.doesNotMatch(body, /https?:\/\/(?!localhost:5173)[\w.]+/, `${name} only links to this install`);
    assert.doesNotMatch(body, new RegExp(`${PASSWORD}|${NEW}`), name);
    assert.match(body, /Sent by Hyphen Command Center at localhost:5173/, name);
  }
  assert.match(mails.code.subject, /^\d{5} is your sign-in code$/);
  assert.match(mails.code.body, new RegExp(mails.code.subject.slice(0, 5)));
  assert.match(mails.invitation.body, /Ana Admin invited you/);
  assert.doesNotMatch(mails.confirm.body, /Buy at/, "a stranger's words don't go to an address they chose");
});

test("someone hears about it when their password changes", async () => {
  await setConfig({ two_factor_auth: false });
  const user = await createUser();
  assert.equal((await patch(`/api/v1/users/${user.uid}/reset-password`, { password: NEW, current: PASSWORD }, { as: user })).status, 200);
  const [mail] = await mailTo(user.email);
  assert.equal(mail?.subject, "Your password was changed");
  assert.match(mail.body, /\d{1,2} \w+ 20\d\d at \d\d:\d\d UTC/);
  assert.match(mail.body, NOT_ME);

  const other = await createUser();
  await post("/api/v1/users/account/password/reset", { identifier: other.email });
  const [{ token }] = await tokensOf(other, "password");
  assert.deepEqual((await post("/api/v1/users/account/password/change", { token, password: NEW })).json, { ok: true });
  const subjects = (await mailTo(other.email, { count: 2 })).map((m) => m.subject);
  assert.deepEqual(subjects, ["Choose a new password", "Your password was changed"]);
});

test("choosing a first password is not a change", async () => {
  await setConfig({ two_factor_auth: false });
  const fresh = await createUser({ reset_password: true });
  const { cookies } = await signIn(fresh);
  assert.equal((await patch(`/api/v1/users/${fresh.uid}/reset-password`, { password: NEW }, { cookies })).status, 200);
  assert.deepEqual(await mailTo(fresh.email, { wait: 700 }), []);

  const admin = await createUser({ role: ROLE.ADMIN });
  const email = `first-${admin.username}@example.test`;
  assert.equal((await post("/api/v1/users", { name: "New", email, role: ROLE.VISITOR }, { as: admin })).status, 200);
  const token = (await mailTo(email))[0].body.match(/account\/invitation\/([\w-]+)/)[1];
  assert.equal((await post("/api/v1/users/account/complete", { token, name: "New", username: `new-${admin.username}`, password: NEW })).status, 200);
  assert.equal((await mailTo(email, { count: 2, wait: 700 })).length, 1, "only the invitation");
});

test("'It wasn't me' shuts everyone out and starts a reset", async () => {
  await setConfig({ two_factor_auth: false });
  const user = await createUser();
  const thief = (await signIn(user)).cookies;
  const changed = await patch(`/api/v1/users/${user.uid}/reset-password`, { password: NEW, current: PASSWORD }, { cookies: thief });
  const [mail] = await mailTo(user.email);
  const [, token] = mail.body.match(NOT_ME);
  assert.equal((await get("/about", { cookies: changed.cookies })).status, 200);

  assert.equal((await get(`/account/not-me/${token}`)).status, 200);
  assert.equal((await get("/about", { cookies: changed.cookies })).status, 200, "opening the page changes nothing");
  assert.equal((await post("/api/v1/users/account/password/change", { token, password: "mine now 123" })).status, 400, "it is not a link to choose a password");

  const done = await notMe(token);
  assert.deepEqual([done.status, done.json], [200, { sent: true }]);
  assert.equal((await get("/about", { cookies: changed.cookies })).location, "/signin");
  assert.equal((await signIn(user, NEW)).status, 401, "the thief's password");
  assert.equal((await signIn(user, PASSWORD)).status, 401, "the stolen password");
  const mails = await mailTo(user.email, { count: 2 });
  assert.deepEqual(mails.map((m) => m.subject), ["Your password was changed", "Choose a new password"]);
  const link = (await tokensOf(user, "password")).find((t) => t.valid);
  assert.deepEqual((await post("/api/v1/users/account/password/change", { token: link.token, password: "all mine again" })).json, { ok: true });
  assert.equal((await signIn(user, "all mine again")).status, 200);

  assert.equal((await notMe(token)).status, 400, "it works once");
  assert.equal((await signIn(user, "all mine again")).status, 200);
});

test("'It wasn't me' takes nothing else", async () => {
  const user = await createUser();
  await post("/api/v1/users/account/password/reset", { identifier: user.email });
  const [reset] = await tokensOf(user, "password");
  for (const token of [reset.token, "nothing", "", null, true, { like: "" }, [reset.token]]) assert.equal((await notMe(token)).status, 400, JSON.stringify(token));

  assert.equal((await patch(`/api/v1/users/${user.uid}/reset-password`, { password: NEW, current: PASSWORD }, { as: user })).status, 200);
  await mailTo(user.email, { count: 2 });
  const [old] = await tokensOf(user, "not-me");
  await sql`update verification_token set created_at = now() - interval '8 days' where token = ${old.token}`;
  assert.equal((await notMe(old.token)).status, 400, "after a week");
  assert.notEqual((await findUser(user.uid)).password, user.password);
  assert.equal((await signIn(user, NEW)).status, 200, "nothing happened");
});

test("the About page says when the last email went out, and never to whom", async () => {
  const user = await createUser();
  await post("/api/v1/users/account/password/reset", { identifier: user.email });
  assert.equal((await mailTo(user.email)).length, 1);
  const { status, text } = await get("/about/__data.json", { as: await createUser() });
  assert.equal(status, 200);
  assert.match(text, /"sent"/);
  assert.ok(!text.includes(user.email), "no address");
});
