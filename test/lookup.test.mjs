import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser, get, post, setConfig, sql } from "./support/app.mjs";

const search = (body, options) => post("/api/v1/users/search", body, options);
const valid = (body, options) => post("/api/v1/users/valid", body, options);

test("on a private site a stranger can't look anyone up", async () => {
  await setConfig({ public_site: false });
  const user = await createUser();
  assert.equal((await search({ email: user.email })).status, 403);
  assert.equal((await search({ email: user.email }, { cookies: { sitename: "Other" } })).status, 403);
});

test("a public site can ask if an email address is free, and nothing else", async () => {
  await setConfig({ public_site: true });
  const user = await createUser();
  assert.deepEqual((await search({ email: user.email })).json, { valid: false });
  assert.deepEqual((await search({ email: "nobody@example.test" })).json, { valid: true });

  for (const body of [
    { password: user.password },
    { uid: user.uid },
    { role: 5 },
    { email: user.email, role: user.role },
    { email: { like: "@" } },
    { email: [user.email] },
    { email: "" },
    {},
    [],
    null,
  ]) {
    const res = await search(body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.json?.valid, undefined);
  }
});

test("the username check used while signing up answers for usernames and emails only", async () => {
  const user = await createUser();
  const [{ uid: token }] = await sql`insert into registration ${sql({ name: "New", email: "new@example.test", verified: true })} returning uid`;
  const options = { headers: { token } };
  assert.deepEqual((await valid({ username: user.username }, options)).json, { username: false });
  assert.deepEqual((await valid({ username: "free-username", email: user.email }, options)).json, { username: true, email: false });
  for (const body of [{ password: user.password }, { role: 5 }, { username: { like: "a" } }]) {
    const res = await valid(body, options);
    assert.equal(res.status, 400, JSON.stringify(body));
  }
  assert.equal((await valid({ username: user.username })).status, 401);
});

test("the setting that opens the site can't be chosen by the visitor", async () => {
  await setConfig({ public_site: false });
  await sql`insert into config ${sql({ id: 901, key: "Open", site_name: "Open", site_description: "", public_site: true })}`;
  try {
    assert.equal((await search({ email: "nobody@example.test" }, { cookies: { sitename: "Open" } })).status, 403);
    assert.equal((await get("/signin", { cookies: { sitename: "Nowhere" } })).status, 200);
    assert.equal((await get("/users", { cookies: { sitename: "Nowhere" } })).location, "/signin");
  } finally {
    await sql`delete from config where key = 'Open'`;
  }
});
