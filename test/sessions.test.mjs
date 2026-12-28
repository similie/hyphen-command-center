import { after, test } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import jwt from "jsonwebtoken";
import { io } from "socket.io-client";
import { PASSWORD, ROLE, createUser, del, findUser, get, patch, post, put, redis, setConfig, sql, stack, tokenFor } from "./support/app.mjs";

const sockets = [];
after(() => sockets.forEach((s) => s.disconnect()));
const watch = (token) =>
  new Promise((resolve) => {
    const socket = io(stack.app, { transports: ["websocket"], forceNew: true, reconnection: false, extraHeaders: { cookie: `e_ses_val=${token}` } });
    sockets.push(socket);
    socket.on("connect", () => resolve(socket));
    socket.on("connect_error", () => resolve(socket));
  });
const wait = async (check, ms = 2000) => {
  const end = Date.now() + ms;
  while (Date.now() < end && !check()) await new Promise((r) => setTimeout(r, 20));
  return check();
};

/** Which parts of the app still accept this session. */
const accepted = async (user, token) => {
  const cookies = { e_ses_val: token };
  const [page, record, tap, session] = await Promise.all([
    get("/about", { cookies }),
    get(`/api/v1/users/${user.uid}`, { cookies }),
    get("/api/v1/users/tap", { cookies }),
    get("/api/v1/users/session", { cookies }),
  ]);
  return { page: page.status === 200, record: record.status === 200 || (assert.equal(record.status, 401), false), tap: tap.json?.ok === true, session: session.json?.ok === true };
};
const YES = { page: true, record: true, tap: true, session: true };
const NO = { page: false, record: false, tap: false, session: false };
const signIn = async (user, password = PASSWORD) => {
  const res = await post("/api/v1/users/login", { identifier: user.username, password });
  assert.equal(res.status, 200, res.text);
  return res.cookies.e_ses_val;
};
const change = (values) => async (user, admin) => {
  const res = await put("/api/v1/users", { values, where: { uid: user.uid } }, { as: admin });
  assert.equal(res.status, 200, res.text);
};

for (const [what, act] of [
  ["blocked", change({ role: ROLE.BLOCKED })],
  ["switched off", change({ active: false })],
  ["given another role", change({ role: ROLE.VISITOR })],
  ["blocked and removed", async (user, admin) => {
    await change({ role: ROLE.BLOCKED })(user, admin);
    assert.equal((await del("/api/v1/users", { uid: user.uid }, { as: admin })).status, 200);
  }],
]) {
  test(`someone who is ${what} is signed out everywhere on the next request`, async () => {
    const admin = await createUser({ role: ROLE.ADMIN });
    const user = await createUser({ role: ROLE.MANAGER });
    const tokens = [await signIn(user), await signIn(user)];
    const feed = await watch(tokens[0]);
    assert.ok(feed.connected);
    for (const token of tokens) assert.deepEqual(await accepted(user, token), YES);

    await act(user, admin);
    for (const token of tokens) assert.deepEqual(await accepted(user, token), NO);
    assert.ok(await wait(() => !feed.connected), "the live feed is still open");
    assert.equal((await watch(tokens[1])).connected, false, "the live feed opens again");
    // The API service reads this key.
    const { issued } = jwt.decode(tokens[1]);
    assert.ok(Number(await redis.get(`session-valid-after:${user.uid}`)) > issued);
    assert.ok((await redis.ttl(`session-valid-after:${user.uid}`)) >= 3600, "it is forgotten before the session runs out");
  });
}

test("changing something else signs nobody out", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  const user = await createUser({ role: ROLE.MANAGER });
  const token = await signIn(user);
  await change({ name: "New name", role: ROLE.MANAGER, active: true })(user, admin);
  assert.deepEqual(await accepted(user, token), YES);
});

test("changing your password keeps this browser and signs out the others", async () => {
  const user = await createUser({ role: ROLE.MANAGER });
  const [here, elsewhere] = [await signIn(user), await signIn(user)];
  const res = await patch(`/api/v1/users/${user.uid}/reset-password`, { password: "another long password", current: PASSWORD }, { cookies: { e_ses_val: here } });
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(await accepted(user, res.cookies.e_ses_val), YES);
  for (const token of [here, elsewhere]) assert.deepEqual(await accepted(user, token), NO);
  assert.ok(await signIn(user, "another long password"));
});

test("a password changed by email signs everyone out", async () => {
  const user = await createUser({ role: ROLE.MANAGER });
  const token = await signIn(user);
  await post("/api/v1/users/account/password/reset", { identifier: user.email });
  const [{ token: link }] = await sql`select token from verification_token where user_id = ${user.uid} and context = 'password'`;
  assert.deepEqual((await post("/api/v1/users/account/password/change", { token: link, password: "another long password" })).json, { ok: true });
  assert.deepEqual(await accepted(user, token), NO);
});

test("a session is renewed from the database, not from its own copy", async () => {
  const user = await createUser({ role: ROLE.ADMIN });
  const old = tokenFor(user, { expiresIn: 200 });
  await sql`update "user" set role = ${ROLE.VISITOR}, name = 'Newer name' where uid = ${user.uid}`;
  const res = await get("/api/v1/users/session", { cookies: { e_ses_val: old } });
  const renewed = jwt.decode(res.cookies.e_ses_val);
  assert.equal(renewed.user.role, ROLE.VISITOR);
  assert.equal(renewed.user.name, "Newer name");
  assert.equal(renewed.user.password, undefined);
  assert.ok(renewed.exp - Date.now() / 1000 > 3000);

  for (const values of [{ role: ROLE.BLOCKED }, { role: ROLE.GUEST }, { role: ROLE.VISITOR, active: false }]) {
    await sql`update "user" set ${sql(values)} where uid = ${user.uid}`;
    assert.deepEqual(await accepted(user, old), { ...NO, tap: true }, JSON.stringify(values));
  }
});

test("a Guest or Blocked session from before is refused", async () => {
  for (const role of [ROLE.GUEST, ROLE.BLOCKED]) {
    const user = await createUser({ role });
    assert.deepEqual(await accepted(user, tokenFor(user)), NO);
  }
});

test("a Guest is told to wait, a blocked person gets the same answer as a wrong password", async () => {
  const attempt = async (values, password = PASSWORD) => {
    const user = await createUser(values);
    const res = await post("/api/v1/users/login", { identifier: user.username, password });
    assert.equal(res.cookies.e_ses_val, undefined);
    assert.equal(res.cookies["s-trusted-browser"], undefined);
    return { status: res.status, body: res.json };
  };
  const guest = await attempt({ role: ROLE.GUEST });
  assert.deepEqual(guest, { status: 403, body: { success: false, pending: true } });
  const wrong = await attempt({ role: ROLE.MANAGER }, "wrong");
  assert.equal(wrong.status, 401);
  assert.deepEqual(await attempt({ role: ROLE.GUEST }, "wrong"), wrong);
  assert.deepEqual(await attempt({ role: ROLE.BLOCKED }), wrong);
  assert.deepEqual(await attempt({ role: ROLE.MANAGER, active: false }), wrong);
});

test("someone who signs up as a Guest waits for approval, then can sign in", async () => {
  await setConfig({ public_site: true, default_role: ROLE.GUEST });
  const email = `new-${Date.now()}@example.test`;
  const [{ uid }] = await sql`insert into registration ${sql({ name: "New", email, verified: true })} returning uid`;
  const username = `new-${uid.slice(0, 8)}`;
  const res = await post("/api/v1/users/account/complete", { uid, name: "New", username, password: PASSWORD });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.pending, true);
  assert.deepEqual(res.cookies, {});
  await change({ role: ROLE.VISITOR })(await findUser(uid), await createUser({ role: ROLE.ADMIN }));
  assert.ok(await signIn({ username }));
});

/** Sends a request except for its last byte, and gives a way to finish it. */
const hold = async (method, path, body, token) => {
  const text = JSON.stringify(body);
  let answer;
  const req = request(stack.app + path, { method, headers: { "content-type": "application/json", "content-length": Buffer.byteLength(text), cookie: `e_ses_val=${token}` } });
  const done = new Promise((resolve, reject) => {
    req.on("error", reject);
    req.on("response", (res) => {
      res.resume();
      answer = { status: res.statusCode, cookie: res.headers["set-cookie"]?.join().match(/e_ses_val=([^;]+)/)?.[1] };
      resolve(answer);
    });
  });
  req.write(text.slice(0, -1));
  await new Promise((r) => setTimeout(r, 250));
  return () => (req.end(text.slice(-1)), done);
};

test("a request that was still arriving when the sessions ended changes nothing", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  const { id } = (await sql`select id from config where key = 'Similie'`)[0];
  const email = `held-${Date.now()}@example.test`;
  for (const [method, path, body] of [
    ["PUT", () => "/api/v1/users", (u) => ({ values: { name: "Held" }, where: { uid: u.uid } })],
    ["PATCH", (u) => `/api/v1/users/${u.uid}/profile`, () => ({ name: "Held" })],
    ["PATCH", (u) => `/api/v1/users/${u.uid}/reset-password`, () => ({ password: "the thief's own password", current: PASSWORD })],
    ["POST", () => "/api/v1/users", () => ({ name: "Held", username: email, email, role: ROLE.ADMIN })],
    ["PUT", () => "/api/v1/config/site", () => ({ values: { siteDescription: "Held" }, where: { id } })],
  ]) {
    const user = await createUser({ role: ROLE.ADMIN });
    const finish = await hold(method, path(user), body(user), await signIn(user));
    await change({ role: ROLE.BLOCKED })(user, admin);
    const before = await findUser(user.uid);
    const res = await finish();
    assert.deepEqual(res, { status: 401, cookie: undefined }, `${method} ${path(user)}`);
    assert.deepEqual(await findUser(user.uid), before);
  }
  assert.equal((await sql`select count(*)::int as n from "user" where email = ${email}`)[0].n, 0);
  assert.notEqual((await sql`select site_description from config where id = ${id}`)[0].site_description, "Held");
});

test("a copied session can't outlive a new password by renewing itself", async () => {
  const user = await createUser();
  const copy = await signIn(user);
  const { cookies } = await patch(`/api/v1/users/${user.uid}/profile`, { name: "Same person" }, { as: copy });
  assert.equal(jwt.decode(cookies.e_ses_val).issued, jwt.decode(copy).issued, "it keeps the time it was first issued");

  for (let round = 0; round < 3; round++) {
    const owner = await signIn(user, round ? `password number ${round - 1}` : PASSWORD);
    const stolen = await signIn(user, round ? `password number ${round - 1}` : PASSWORD);
    let stop = false;
    const loops = Array.from({ length: 6 }, async () => {
      let token = stolen;
      while (!stop) token = (await patch(`/api/v1/users/${user.uid}/profile`, { name: "Thief" }, { as: token })).cookies.e_ses_val ?? token;
      return token;
    });
    await new Promise((r) => setTimeout(r, 60));
    const res = await patch(`/api/v1/users/${user.uid}/reset-password`, { password: `password number ${round}`, current: round ? `password number ${round - 1}` : PASSWORD }, { as: owner });
    assert.equal(res.status, 200, res.text);
    await new Promise((r) => setTimeout(r, 60));
    stop = true;
    for (const token of await Promise.all(loops)) assert.deepEqual(await accepted(user, token), NO, `round ${round}`);
    assert.deepEqual(await accepted(user, res.cookies.e_ses_val), YES, "the owner stays signed in");
  }
});
