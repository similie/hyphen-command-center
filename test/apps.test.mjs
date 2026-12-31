// Programs come in with a key that belongs to the install, and an admin decides about them.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import jwt from "jsonwebtoken";
import { appLog, createUser, del, get, hashOf, post, put, request, ROLE, sql, stack } from "./support/app.mjs";
import { pretendApi } from "./support/pretend-api.mjs";

const PATH = "/api/v1/apps";
const IN = "/api/apps/v1";
let api, admin;
let answer;
const said = (req, res) => res.setHeader("content-type", "application/json").end('{"items":[]}');
before(async () => {
  api = await pretendApi((...a) => answer(...a));
  admin = await createUser({ role: ROLE.ADMIN });
});
beforeEach(() => ((answer = said), (api.calls.length = 0)));
after(() => api.close());

const make = async (values = {}, as = admin) => {
  const res = await post(PATH, { name: "Parabl", may: "read", sites: null, days: null, ...values }, { as });
  assert.equal(res.status, 200, res.text);
  return res.json;
};
const ask = (key, path = "/devices", { headers = {}, method = "GET", ...options } = {}) =>
  request(method, IN + path, { headers: { ...(key && { authorization: `Bearer ${key}` }), ...headers }, ...options });

test("a key is shown once, and nobody can read it again", async () => {
  const { app, key } = await make({ name: "  Parabl on the farm server ", days: 30 });
  assert.match(key, /^hyphen_app_[\w-]{43}$/);
  assert.deepEqual([app.name, app.ending, app.paused, app.lastUsedAt], ["Parabl on the farm server", key.slice(-4), false, null]);
  assert.deepEqual(app.madeBy, { uid: admin.uid, name: admin.name });
  assert.ok(Math.abs(Date.parse(app.expiresAt) - Date.now() - 30 * 86_400_000) < 60_000);
  assert.equal((await make()).app.expiresAt, null);

  const { text, json } = await get(PATH, { as: admin });
  assert.deepEqual(json.find(({ uid }) => uid === app.uid), app);
  const [row] = await sql`select * from app where uid = ${app.uid}`;
  assert.equal(row.key_hash, hashOf(key));
  for (const where of [text, JSON.stringify(row), await appLog()]) assert.ok(!where.includes(key));
  assert.ok(!text.includes(row.key_hash));
});

test("only an admin sees and makes them", async () => {
  const { app } = await make();
  for (const role of [undefined, ROLE.VISITOR, ROLE.MANAGER, ROLE.USER_MANAGER]) {
    const as = role && (await createUser({ role }));
    const tries = [get(PATH, { as }), post(PATH, { name: "x", may: "read", sites: null, days: null }, { as }), put(`${PATH}/${app.uid}`, { name: "x", may: "run", sites: null }, { as }), post(`${PATH}/${app.uid}/key`, { days: null }, { as }), put(`${PATH}/${app.uid}/paused`, { paused: true }, { as }), post(`${PATH}/stop`, {}, { as }), del(`${PATH}/${app.uid}`, {}, { as })];
    for (const { status } of await Promise.all(tries)) assert.equal(status, 401, `role ${role}`);
  }
  // A session from before somebody lost the role doesn't count.
  const former = await createUser({ role: ROLE.ADMIN });
  await sql`update "user" set role = ${ROLE.MANAGER} where uid = ${former.uid}`;
  assert.equal((await get(PATH, { as: former })).status, 401);
  assert.deepEqual((await get(PATH, { as: admin })).json.find(({ uid }) => uid === app.uid), app);
});

test("a call goes on to the API as the app, for a minute and without a person", async () => {
  const sites = [randomUUID()];
  const { app, key } = await make({ sites, may: "run" });
  answer = (req, res) => res.writeHead(429, { "content-type": "application/json", "retry-after": "7", "x-secret": "1" }).end('{"message":"later"}');
  const res = await fetch(`${stack.app}${IN}/devices/North%20field%2F2/readings?limit=5&cursor=a%2Bb`, { headers: { authorization: `Bearer ${key}`, cookie: "e_ses_val=whatever", "x-forwarded-host": "elsewhere.test" } });
  assert.deepEqual([res.status, res.headers.get("retry-after"), res.headers.get("x-secret"), await res.json()], [429, "7", null, { message: "later" }]);
  const [call, ...others] = api.calls;
  assert.equal(others.length, 0);
  // As it was written, or a name with a slash in it would be another address.
  assert.equal(`${call.method} ${call.url}`, "GET /api/v2/apps/v1/devices/North%20field%2F2/readings?limit=5&cursor=a%2Bb");
  for (const name of ["authorization", "cookie", "x-forwarded-host"]) assert.equal(call.headers[name], undefined, name);
  const { iat, exp, ...session } = jwt.verify(call.headers.authentication.replace("Bearer ", ""), stack.secret);
  assert.deepEqual(session, { app: { id: app.uid, name: "Parabl", may: "run", sites } });
  assert.equal(exp - iat, 60);
  assert.equal((await ask(key, "")).status, 429);
  assert.equal(api.calls[1].url, "/api/v2/apps/v1");
});

test("a program that listens can wait for an answer, and forget a listener", async () => {
  const { key } = await make();
  const body = { by: "run-12345", kinds: ["reading"], wait: 25 };
  answer = (req, res) => setTimeout(() => res.setHeader("content-type", "application/json").end('{"events":[],"place":"7","gap":null}'), 6500);
  const [waited, other] = await Promise.all([ask(key, "/listeners/parabl", { method: "POST", body }), ask(key, "/listeners/parabl", { method: "POST", body })]);
  assert.deepEqual([waited.status, waited.json, other.status], [200, { events: [], place: "7", gap: null }, 200]);
  assert.deepEqual([api.calls[0].method, api.calls[0].url, JSON.parse(api.calls[0].body)], ["POST", `/api/v2/apps/v1/listeners/parabl`, body]);

  answer = said;
  assert.equal((await ask(key, "/listeners/parabl", { method: "DELETE" })).status, 200);
  assert.equal(api.calls.at(-1).method, "DELETE");
  for (const method of ["PUT", "PATCH"]) assert.equal((await ask(key, "/listeners/parabl", { method, body: {} })).status, 405);
  assert.equal((await ask(undefined, "/listeners/parabl", { method: "DELETE" })).status, 401);
});

test("without a key that works, nothing gets to the API", async () => {
  const [ended, expired, paused, old, fine] = [await make(), await make(), await make(), await make(), await make()];
  await del(`${PATH}/${ended.app.uid}`, {}, { as: admin });
  await sql`update app set expires_at = now() - interval '1 second' where uid = ${expired.app.uid}`;
  assert.equal((await put(`${PATH}/${paused.app.uid}/paused`, { paused: true }, { as: admin })).json.paused, true);
  const renewed = (await post(`${PATH}/${old.app.uid}/key`, { days: 90 }, { as: admin })).json;
  api.calls.length = 0;
  for (const key of [undefined, "hyphen_app_", `hyphen_app_${"a".repeat(43)}`, `${fine.key}a`, fine.key.slice(11), hashOf(fine.key), ended.key, old.key]) {
    const res = await ask(key);
    assert.equal(res.status, 401, key);
    assert.match(res.json.message, /under Apps/);
  }
  const late = await ask(expired.key);
  assert.deepEqual([late.status, /ran out/.test(late.json.message)], [401, true]);
  const held = await ask(paused.key);
  assert.deepEqual([held.status, /paused/.test(held.json.message)], [403, true]);
  // Only a header. An address ends up in logs, and a browser sends a cookie by itself.
  assert.equal((await ask(undefined, `/devices?key=${fine.key}&access_token=${fine.key}`)).status, 401);
  assert.equal((await ask(undefined, "/devices", { as: admin })).status, 401);
  assert.equal(api.calls.length, 0);

  assert.equal((await ask(fine.key)).status, 200);
  assert.equal((await ask(renewed.key)).status, 200);
  assert.deepEqual([renewed.app.uid, renewed.app.name, renewed.app.ending], [old.app.uid, old.app.name, renewed.key.slice(-4)]);
  await put(`${PATH}/${paused.app.uid}/paused`, { paused: false }, { as: admin });
  assert.equal((await ask(paused.key)).status, 200);
});

test("its key opens nothing else, and no other key opens this", async () => {
  const { key } = await make();
  const headers = { authorization: `Bearer ${key}` };
  assert.equal((await post("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" }, { headers })).status, 401);
  for (const path of ["/api/v2/devices", "/api/v1/users/people", "/api/v1/agents", PATH]) assert.equal((await get(path, { headers })).status, 401, path);
  const manager = await createUser({ role: ROLE.MANAGER });
  const agent = (await post("/api/v1/agents", { name: "Claude", may: "look", sites: null, days: 30 }, { as: manager })).json;
  assert.equal((await ask(agent.key)).status, 401);
  // Nor a session of the API, if one ever got out.
  const session = jwt.sign({ app: { id: randomUUID(), name: "x", may: "run", sites: null } }, stack.secret, { expiresIn: "1m" });
  assert.equal((await get(PATH, { as: session })).status, 401);
  api.calls.length = 0;
  // Sent as they are: fetch would tidy them up first.
  const { request: raw } = await import("node:http");
  for (const path of [`${IN}/../../v2/devices`, `${IN}/%2e%2e/%2e%2e/devices`, `${IN}/..%2f..%2fdevices`, `${IN}//../../sites`, `${IN}\\..\\..\\sites`]) {
    const status = await new Promise((resolve, reject) => raw(`${stack.app}/`, { path, headers }, (res) => (res.resume(), resolve(res.statusCode))).on("error", reject).end());
    // The way to sign in is what anybody gets who comes in elsewhere.
    assert.ok(status >= 300 || api.calls.length, `${path} ${status}`);
  }
  for (const { url } of api.calls) assert.match(url, /^\/api\/v2\/apps\/v1(\/|\?|$)/);
});

test("the key goes on working when the admin who made it leaves", async () => {
  const leaving = await createUser({ role: ROLE.ADMIN });
  const { app, key } = await make({ name: "Stays" }, leaving);
  // Nobody is deleted who isn't blocked.
  await sql`update "user" set active = false where uid = ${leaving.uid}`;
  assert.equal((await ask(key)).status, 200);
  assert.equal((await del("/api/v1/users", { uid: leaving.uid }, { as: admin })).status, 200);
  assert.equal((await ask(key)).status, 200);
  assert.equal((await get(PATH, { as: admin })).json.find(({ uid }) => uid === app.uid).madeBy, null);
});

test("changing, pausing all, and what is refused", async () => {
  const { app, key } = await make();
  const sites = [randomUUID()];
  const changed = await put(`${PATH}/${app.uid}`, { name: "Archive", may: "read", sites: [...sites, ...sites], paused: true, keyHash: "x" }, { as: admin });
  assert.deepEqual(changed.json, { ...app, name: "Archive", sites });
  await ask(key);
  assert.deepEqual(jwt.decode(api.calls.at(-1).headers.authentication.slice(7)).app.sites, sites);

  assert.ok((await post(`${PATH}/stop`, {}, { as: admin })).json.every(({ paused }) => paused));
  assert.equal((await ask(key)).status, 403);

  const fine = { name: "x", may: "read", sites: null, days: null };
  for (const [values, words] of [[{ name: " " }, /name/], [{ name: "x".repeat(81) }, /name/], [{ may: "all" }, /may do/], [{ sites: [] }, /site/], [{ sites: ["x"] }, /site/], [{ sites: undefined }, /site/], [{ days: 7 }, /how long/], [{ days: undefined }, /how long/]]) {
    const { status, json } = await post(PATH, { ...fine, ...values }, { as: admin });
    assert.deepEqual([status, words.test(json.message)], [400, true], JSON.stringify(values));
  }
  assert.equal((await put(`${PATH}/${app.uid}/paused`, { paused: "yes" }, { as: admin })).status, 400);
  for (const uid of [randomUUID(), "x"])
    for (const res of [await put(`${PATH}/${uid}`, fine, { as: admin }), await del(`${PATH}/${uid}`, {}, { as: admin }), await post(`${PATH}/${uid}/key`, { days: null }, { as: admin }), await put(`${PATH}/${uid}/paused`, { paused: true }, { as: admin })])
      assert.equal(res.status, 404);
});

test("what still waits for a device is canceled when an app may do less, is paused or ends", async () => {
  const orders = ({ uid }) => `DELETE /api/v2/apps/${uid}/orders`;
  const held = () => api.calls.splice(0).map(({ method, url }) => `${method} ${url}`);
  const [a, b] = [randomUUID(), randomUUID()];
  const { app } = await make({ may: "run", sites: [a, b] });
  const change = (values) => put(`${PATH}/${app.uid}`, { name: "x", may: "run", sites: [a, b], ...values }, { as: admin });
  for (const [values, less] of [[{}, false], [{ name: "y" }, false], [{ sites: [a] }, true], [{ sites: [b, a] }, false], [{ sites: null }, false], [{ sites: [a, b] }, true], [{ may: "read" }, true], [{ may: "run" }, false]]) {
    assert.equal((await change(values)).status, 200);
    assert.deepEqual(held(), less ? [orders(app)] : [], JSON.stringify(values));
  }
  await put(`${PATH}/${app.uid}/paused`, { paused: true }, { as: admin });
  assert.deepEqual(held(), [orders(app)]);
  await put(`${PATH}/${app.uid}/paused`, { paused: false }, { as: admin });
  assert.deepEqual(held(), []);

  const { app: other } = await make({ may: "run" });
  await post(`${PATH}/stop`, {}, { as: admin });
  const all = held();
  for (const one of [app, other]) assert.ok(all.includes(orders(one)));
  await post(`${PATH}/stop`, {}, { as: admin });
  assert.deepEqual(held(), [], "those are paused already");

  // It asks as the admin, and the app is stopped here whether the API can do its part or not.
  answer = (req, res) => res.writeHead(500).end("{}");
  assert.equal((await del(`${PATH}/${other.uid}`, {}, { as: admin })).status, 200);
  const [{ headers, method, url }] = api.calls;
  assert.equal(`${method} ${url}`, orders(other));
  assert.equal(jwt.decode(headers.authentication.slice(7)).user.role, ROLE.ADMIN);
  assert.ok(!(await get(PATH, { as: admin })).json.some(({ uid }) => uid === other.uid));
});

test("an order goes on to the API, and one can be taken back", async () => {
  const { key } = await make({ may: "run" });
  const body = { id: randomUUID(), function: "openGate", value: "40", wait: 25 };
  assert.equal((await ask(key, "/devices/North%20field/orders", { method: "POST", body })).status, 200);
  await ask(key, `/orders/${body.id}?wait=25`);
  await ask(key, `/orders/${body.id}`, { method: "DELETE" });
  assert.deepEqual(api.calls.map(({ method, url }) => `${method} ${url.replace("/api/v2/apps/v1", "")}`), ["POST /devices/North%20field/orders", `GET /orders/${body.id}?wait=25`, `DELETE /orders/${body.id}`]);
  assert.deepEqual(JSON.parse(api.calls[0].body), body);
});

test("it says when an app was last used", async () => {
  const { app, key } = await make();
  await ask(key);
  for (let i = 0; ; i++) {
    const { lastUsedAt } = (await get(PATH, { as: admin })).json.find(({ uid }) => uid === app.uid);
    if (lastUsedAt && Math.abs(Date.parse(lastUsedAt) - Date.now()) < 10_000) break;
    assert.ok(i < 50, "it was never noted");
    await new Promise((r) => setTimeout(r, 50));
  }
});
