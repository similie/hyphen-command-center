import { test } from "node:test";
import assert from "node:assert/strict";
import { PASSWORD, ROLE, createUser, get, patch, post, setConfig } from "./support/app.mjs";

const NEW = "a brand new password";
const signIn = (identifier, password) => post("/api/v1/users/login", { identifier, password });
const choose = (uid, cookies, password = NEW) => patch(`/api/v1/users/${uid}/reset-password`, { password }, { cookies });

test("the page to choose a new password isn't for strangers", async () => {
  assert.equal((await get("/password")).location, "/signin");
});

test("someone who has to choose a new password does that first", async () => {
  await setConfig({ two_factor_auth: false });
  const user = await createUser({ role: ROLE.MANAGER, reset_password: true });
  const res = await signIn(user.username, PASSWORD);
  assert.equal(res.status, 200);
  const { cookies } = res;
  for (const path of ["/", "/about", "/devices"]) {
    const page = await get(path, { cookies });
    assert.deepEqual([page.status, page.location], [303, "/password"], path);
  }
  assert.equal((await get("/password", { cookies })).status, 200);

  assert.equal((await choose(user.uid, cookies, PASSWORD)).status, 400, "the same password again");
  assert.equal((await get("/about", { cookies })).location, "/password");
  const changed = await choose(user.uid, cookies);
  assert.equal(changed.status, 200, changed.text);
  assert.equal((await get("/about", { cookies: changed.cookies })).status, 200);
  const next = await signIn(user.username, NEW);
  assert.equal((await get("/about", { cookies: next.cookies })).status, 200);
});
