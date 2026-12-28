import { test } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { PASSWORD, ROLE, appLog, createUser, findUser, get, patch, post, setConfig, sql } from "./support/app.mjs";

const NEW = "a brand new password";
const signIn = (identifier, password) => post("/api/v1/users/login", { identifier, password });
const choose = (uid, cookies, password = NEW) => patch(`/api/v1/users/${uid}/reset-password`, { password }, { cookies });

test("the page to choose a new password exists, for people who are signed in", async () => {
  assert.equal((await get("/password")).location, "/signin");
  assert.equal((await get("/password", { as: await createUser() })).status, 200);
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

test("a new install's admin starts with a one-time password from the log", async () => {
  await setConfig({ two_factor_auth: false });
  const [admin] = await sql`select * from "user" where username = 'hyphenadmin'`;
  try {
    assert.equal((await signIn("hyphenadmin", "Admin1234")).status, 401);
    assert.equal(admin.reset_password, true);
    const password = (await appLog()).match(/One-time password: (\S+)/)?.[1];
    assert.ok(password?.length >= 16, "it isn't in the log");
    const { cookies } = await signIn("hyphenadmin", password);
    assert.equal((await get("/", { cookies })).location, "/password");
    const changed = await choose(admin.uid, cookies);
    assert.equal(changed.status, 200, changed.text);
    assert.equal((await get("/users", { cookies: changed.cookies })).status, 200);
    assert.equal((await signIn("hyphenadmin", password)).status, 401);
    assert.equal((await findUser(admin.uid)).role, ROLE.ADMIN);
  } finally {
    await sql`update "user" set password = ${admin.password}, reset_password = ${admin.reset_password} where uid = ${admin.uid}`;
  }
});
