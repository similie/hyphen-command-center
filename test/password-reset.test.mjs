import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser, findUser, get, mailTo, PASSWORD, post, sql } from "./support/app.mjs";

const NEW = "a brand new password";
const change = (token, password = NEW) => post("/api/v1/users/account/password/change", { token, password });
const askForReset = async () => {
  const user = await createUser();
  const res = await post("/api/v1/users/account/password/reset", { identifier: user.email });
  assert.equal(res.status, 200);
  const [{ token }] = await sql`select token from verification_token where user_id = ${user.uid} and context = 'password'`;
  return { user, token };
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
