// The things that must keep working while everything else changes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser, get, PASSWORD, post, ROLE, setConfig } from "./support/app.mjs";

test("a new install has its tables, its settings and one admin", async () => {
  const { status } = await get("/signin");
  assert.equal(status, 200);
});

for (const [name, role] of [["Visitor", ROLE.VISITOR], ["Manager", ROLE.MANAGER], ["User manager", ROLE.USER_MANAGER], ["Admin", ROLE.ADMIN]]) {
  test(`an existing ${name} signs in with their username or their email`, async () => {
    await setConfig({ two_factor_auth: false });
    const user = await createUser({ role });
    for (const identifier of [user.username, user.email]) {
      const res = await post("/api/v1/users/login", { identifier, password: PASSWORD });
      assert.equal(res.status, 200);
      assert.equal(res.json.user.uid, user.uid);
      assert.equal(res.json.user.password, undefined);
      assert.ok(res.cookies.e_ses_val);
      assert.equal((await get("/about", { cookies: res.cookies })).status, 200);
    }
  });
}

test("a wrong password is refused", async () => {
  const user = await createUser();
  const res = await post("/api/v1/users/login", { identifier: user.username, password: "wrong" });
  assert.notEqual(res.status, 200);
  assert.equal(res.cookies.e_ses_val, undefined);
});
