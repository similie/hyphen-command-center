import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser, findUser, get, linkTo, mailTo, PASSWORD, patch, post, setConfig, sql } from "./support/app.mjs";

const NEW = "a brand new password";
const change = (token, password = NEW) => post("/api/v1/users/account/password/change", { token, password });
const askForReset = async () => {
  const user = await createUser();
  const res = await post("/api/v1/users/account/password/reset", { identifier: user.email });
  assert.equal(res.status, 200);
  return { user, token: await linkTo(user.email, "forgot-password") };
};
const signIn = (user, password) => post("/api/v1/users/login", { identifier: user.username, password });

for (const [shape, make] of [
  ["a search pattern", (t) => ({ like: t.slice(0, 6) })],
  ["a pattern that matches everything", () => ({ like: "" })],
  ["a comparison", () => ({ gte: "" })],
  ["a range", () => ({ between: { start: "0", end: "z" } })],
  ["a list", (t) => [t]],
  ["true", () => true],
]) {
  test(`a reset is refused when the token is ${shape}`, async () => {
    const { user, token } = await askForReset();
    const res = await change(make(token));
    assert.equal(res.status, 400);
    assert.equal((await findUser(user.uid)).password, user.password);
  });
}

test("the link in the email changes the password once", async () => {
  const { user, token } = await askForReset();
  const [mail] = await mailTo(user.email);
  assert.match(mail.body, new RegExp(`/account/forgot-password/${token}`));
  assert.equal((await get(`/account/forgot-password/${token}`)).status, 200);

  assert.deepEqual((await change(token)).json, { ok: true });
  assert.equal((await signIn(user, NEW)).status, 200);
  assert.notEqual((await signIn(user, PASSWORD)).status, 200);
  assert.equal((await change(token, "yet another password")).status, 400);
  assert.equal((await signIn(user, NEW)).status, 200);
});

test("a new password needs at least 8 characters", async () => {
  const { user, token } = await askForReset();
  for (const password of ["short", "", null, { length: 9 }]) assert.equal((await change(token, password)).status, 400);
  assert.equal((await findUser(user.uid)).password, user.password);
  assert.equal((await change(token)).status, 200, "a refused password does not use up the link");
});

test("what the database keeps of a link doesn't open anything", async () => {
  await setConfig({ two_factor_auth: true });
  const { user, token } = await askForReset();
  assert.equal((await patch(`/api/v1/users/${user.uid}/reset-password`, { password: NEW, current: PASSWORD }, { as: user })).status, 200);
  const notMe = await linkTo(user.email, "not-me", { count: 2 });
  await post("/api/v1/users/account/password/reset", { identifier: user.email });
  const reset = await linkTo(user.email, "forgot-password", { count: 3 });
  const { cookies } = await signIn(user, NEW);
  const code = (await mailTo(user.email, { count: 4 })).at(-1).subject.match(/\d{5}/)[0];
  const trusted = (await post("/api/v1/users/account/otp/verify", { code }, { cookies })).cookies["s-trusted-browser"];
  assert.ok(notMe && reset && reset !== token && trusted);

  const kept = (await sql`select token from verification_token where user_id = ${user.uid}`).map((row) => row.token);
  assert.equal(kept.length, 4);
  for (const secret of [token, notMe, reset, trusted]) assert.ok(!kept.includes(secret));
  for (const value of kept) {
    assert.equal((await change(value)).status, 400);
    assert.equal((await post("/api/v1/users/account/password/not-me", { token: value })).status, 400);
    const again = await post("/api/v1/users/login", { identifier: user.username, password: NEW }, { cookies: { "s-trusted-browser": value } });
    assert.deepEqual(again.json, { success: false, code: true });
  }
  assert.equal((await post("/api/v1/users/login", { identifier: user.username, password: NEW }, { cookies: { "s-trusted-browser": trusted } })).json.success, true);
  assert.deepEqual((await change(reset, "one more password")).json, { ok: true });
  await setConfig({ two_factor_auth: false });
});

test("asking for a link says the same, whoever it is for and however often", async () => {
  const user = await createUser();
  const ask = async (identifier) => {
    const { status, text } = await post("/api/v1/users/account/password/reset", { identifier });
    return [status, text];
  };
  const nobody = await ask("nobody@example.test");
  assert.deepEqual(nobody, [200, '{"ok":true}']);
  for (const identifier of [user.email, user.email, user.username]) {
    assert.deepEqual(await ask(identifier), nobody);
    assert.equal((await mailTo(user.email)).length, 1);
  }
  assert.equal((await mailTo(user.email, { count: 2, wait: 700 })).length, 1, "one link at a time");
});
