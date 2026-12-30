// Agents such as Claude come in with a key, and only as far as the person who connected them.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import jwt from "jsonwebtoken";
import { appLog, createUser, del, get, hashOf, mailTo, PASSWORD, patch, post, put, request, ROLE, setConfig, sql, stack } from "./support/app.mjs";
import { pretendApi } from "./support/pretend-api.mjs";

const PATH = "/api/v1/agents";
let api;
let answer;
const said = (req, res) => res.setHeader("content-type", "application/json").end('{"jsonrpc":"2.0","id":1,"result":{}}');
before(async () => (api = await pretendApi((...a) => answer(...a))));
beforeEach(() => ((answer = said), (api.calls.length = 0)));
after(() => api.close());

const manager = (values) => createUser({ role: ROLE.MANAGER, ...values });
const connect = async (as, values = {}) => {
  const res = await post(PATH, { name: "Claude", sites: null, days: 365, ...values }, { as });
  assert.equal(res.status, 200, res.text);
  return res.json;
};
const QUESTION = { jsonrpc: "2.0", id: 1, method: "tools/list" };
const ask = (key, { headers = {}, body = QUESTION, ...options } = {}) =>
  post("/mcp", body, { headers: { ...(key && { authorization: `Bearer ${key}` }), ...headers }, ...options });

test("a key is shown once, and nobody can read it again", async () => {
  const person = await manager();
  const { agent, key } = await connect(person, { name: "  Claude on my laptop " });
  assert.match(key, /^hyphen_[\w-]{43}$/);
  assert.equal(agent.name, "Claude on my laptop");
  assert.equal(agent.ending, key.slice(-4));
  assert.deepEqual(agent.person, { uid: person.uid, name: person.name });
  assert.ok(Math.abs(Date.parse(agent.expiresAt) - Date.now() - 365 * 86_400_000) < 60_000);
  assert.equal(agent.lastUsedAt, null);

  const { text, json } = await get(PATH, { as: person });
  assert.deepEqual(json, [agent]);
  const [row] = await sql`select * from agent where uid = ${agent.uid}`;
  assert.equal(row.key_hash, hashOf(key));
  for (const where of [text, JSON.stringify(row), await appLog()]) assert.ok(!where.includes(key));
  assert.ok(!text.includes(row.key_hash));
});

test("a call goes on to the API as the person and the agent, for a minute", async () => {
  const person = await manager();
  const sites = [randomUUID()];
  const { agent, key } = await connect(person, { sites });
  const body = { jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "fleet_overview", arguments: {} } };
  const headers = {
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": "2026-07-28",
    "mcp-method": "tools/call",
    "mcp-name": "fleet_overview",
    "x-forwarded-host": "elsewhere.test",
  };
  const res = await ask(key, { body, headers, cookies: { e_ses_val: "whatever" } });
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { jsonrpc: "2.0", id: 1, result: {} });
  assert.equal(api.calls.length, 1);
  const [call] = api.calls;
  assert.equal(`${call.method} ${call.url}`, "POST /api/v2/mcp");
  assert.deepEqual(JSON.parse(call.body), body);
  for (const name of ["accept", "mcp-protocol-version", "mcp-method", "mcp-name"]) assert.equal(call.headers[name], headers[name], name);
  for (const name of ["authorization", "cookie", "x-forwarded-host"]) assert.equal(call.headers[name], undefined, name);

  const { iat, exp, issued, ...session } = jwt.verify(call.headers.authentication.replace("Bearer ", ""), stack.secret);
  assert.deepEqual(session, {
    uid: person.uid,
    user: { uid: person.uid, name: person.name, role: ROLE.MANAGER },
    code: true,
    agent: { id: agent.uid, name: "Claude", sites },
  });
  assert.equal(exp - iat, 60);
  assert.ok(Math.abs(issued - Date.now()) < 10_000);
});

test("the API's answer comes back as it was, also line by line", async () => {
  const { key } = await connect(await manager());
  answer = (req, res) => res.writeHead(200, { "content-type": "text/event-stream" }).end('event: message\ndata: {"id":1}\n\n');
  const lines = await ask(key);
  assert.equal(lines.text, 'event: message\ndata: {"id":1}\n\n');
  answer = (req, res) => res.writeHead(400, { "content-type": "application/json" }).end('{"error":{"code":-32600}}');
  const refused = await ask(key);
  assert.deepEqual([refused.status, refused.json], [400, { error: { code: -32600 } }]);
});

test("without a key that works, nothing gets to the API", async () => {
  const person = await manager();
  const [expired, ended, fine] = await Promise.all([connect(person), connect(person), connect(person)]);
  await sql`update agent set expires_at = now() - interval '1 second' where uid = ${expired.agent.uid}`;
  assert.equal((await del(`${PATH}/${ended.agent.uid}`, {}, { as: person })).status, 200);
  const wrong = [undefined, "hyphen_", `hyphen_${"a".repeat(43)}`, `${fine.key}a`, fine.key.slice(7), hashOf(fine.key), expired.key, ended.key];
  for (const key of wrong) {
    const res = await ask(key);
    assert.equal(res.status, 401, key);
    assert.ok(res.json.message);
  }
  // Only a header. An address ends up in logs, and a browser sends a cookie by itself.
  assert.equal((await post(`/mcp?key=${fine.key}&access_token=${fine.key}`, QUESTION)).status, 401);
  assert.equal((await post("/mcp", QUESTION, { as: person })).status, 401);
  // Some look at the way in first, with nothing to say.
  const bare = await fetch(`${stack.app}/mcp`, { method: "POST", body: "not json" });
  assert.equal(bare.status, 401);
  assert.match(bare.headers.get("www-authenticate"), /^Bearer/);
  assert.equal(api.calls.length, 0);
  assert.equal((await ask(fine.key)).status, 200);
});

test("an agent can do no more than its person can now", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  const person = await manager();
  const { key } = await connect(person);
  const become = async (role) => assert.equal((await put("/api/v1/users", { values: { role }, where: { uid: person.uid } }, { as: admin })).status, 200);
  for (const role of [ROLE.VISITOR, ROLE.BLOCKED]) {
    await become(role);
    const res = await ask(key);
    assert.equal(res.status, 403);
    assert.match(res.json.message, /manager/i);
  }
  assert.equal(api.calls.length, 0);
  const [listed] = (await get(PATH, { as: admin })).json.filter((one) => one.person.uid === person.uid);
  assert.equal(listed.allowed, false);
  assert.equal((await del("/api/v1/users", { uid: person.uid }, { as: admin })).status, 200);
  assert.equal((await ask(key)).status, 401);
  assert.equal((await sql`select count(*)::int as n from agent where person = ${person.uid}`)[0].n, 0);
});

test("who may see and end a connection", async () => {
  const [one, other, visitor, userManager, admin] = await Promise.all([manager(), manager(), ...[ROLE.VISITOR, ROLE.USER_MANAGER, ROLE.ADMIN].map((role) => createUser({ role }))]);
  const { agent, key } = await connect(one);
  const theirs = await connect(admin);
  const seen = async (as) => (await get(PATH, { as })).json.map(({ uid }) => uid);
  assert.deepEqual(await seen(one), [agent.uid]);
  assert.deepEqual(await seen(other), []);
  for (const as of [userManager, admin]) {
    const all = await seen(as);
    assert.ok(all.includes(agent.uid) && all.includes(theirs.agent.uid));
  }
  for (const as of [undefined, visitor]) {
    for (const res of [await get(PATH, { as }), await post(PATH, { name: "x", sites: null, days: 30 }, { as }), await del(`${PATH}/${agent.uid}`, {}, { as })]) assert.equal(res.status, 401);
  }
  assert.equal((await del(`${PATH}/${agent.uid}`, {}, { as: other })).status, 404);
  assert.equal((await del(`${PATH}/nothing`, {}, { as: admin })).status, 404);
  assert.equal((await ask(key)).status, 200);
  assert.equal((await del(`${PATH}/${agent.uid}`, {}, { as: userManager })).status, 200);
  assert.equal((await ask(key)).status, 401, "at once");
  assert.equal((await del(`${PATH}/${agent.uid}`, {}, { as: userManager })).status, 404);
});

test("a connection needs a name, a choice of sites and an end", async () => {
  const as = await manager();
  const site = randomUUID();
  for (const values of [
    { name: "" }, { name: "   " }, { name: 5 }, { name: "a".repeat(81) }, { name: undefined },
    { sites: undefined }, { sites: [] }, { sites: "all" }, { sites: ["nothing"] }, { sites: [site, null] }, { sites: Array.from({ length: 201 }, randomUUID) },
    { days: undefined }, { days: 0 }, { days: 31 }, { days: "30" }, { days: -1 },
  ]) {
    const res = await post(PATH, { name: "Claude", sites: null, days: 30, ...values }, { as });
    assert.equal(res.status, 400, JSON.stringify(values));
    assert.ok(res.json.message);
  }
  assert.equal((await post(PATH, undefined, { as })).status, 400);
  assert.equal((await connect(as, { days: null })).agent.expiresAt, null);
  assert.deepEqual((await connect(as, { sites: [site, site] })).agent.sites, [site]);
  for (let i = 2; i < 20; i++) await connect(as);
  const full = await post(PATH, { name: "One more", sites: null, days: 30 }, { as });
  assert.equal(full.status, 409);
});

test("nobody can choose whose connection it is, or its key", async () => {
  const [as, other] = [await manager(), await createUser({ role: ROLE.ADMIN })];
  const { agent, key } = await connect(as, { person: other.uid, uid: other.uid, keyHash: hashOf("mine"), key: "mine", lastUsedAt: new Date() });
  assert.equal(agent.person.uid, as.uid);
  assert.notEqual(agent.uid, other.uid);
  assert.equal(agent.lastUsedAt, null);
  assert.equal((await ask("mine")).status, 401);
  assert.equal((await ask(key)).status, 200);
});

test("the page says when it was last used", async () => {
  const as = await manager();
  const { agent, key } = await connect(as);
  await ask(key);
  let at;
  for (let i = 0; i < 40 && !at; i++) {
    at = (await get(PATH, { as })).json[0].lastUsedAt;
    if (!at) await new Promise((r) => setTimeout(r, 50));
  }
  assert.ok(Math.abs(Date.parse(at) - Date.now()) < 10_000);
  const [row] = await sql`select created_at, updated_at from agent where uid = ${agent.uid}`;
  assert.equal(+row.created_at, +row.updated_at, "being used is not a change");
});

test("what an agent gets for a minute doesn't open Command Center", async () => {
  const person = await createUser({ role: ROLE.ADMIN });
  const { key } = await connect(person);
  await ask(key);
  const session = api.calls[0].headers.authentication.replace("Bearer ", "");
  assert.equal((await get("/devices", { as: session })).location, "/signin");
  assert.equal((await get(PATH, { as: session })).status, 401);
  assert.equal((await get("/api/v2/devices/", { as: session })).status, 401);
  // And neither does the key.
  assert.equal((await get(PATH, { headers: { authorization: `Bearer ${key}` } })).status, 401);
});

test("only a question comes in, and never from a page elsewhere", async () => {
  const { key } = await connect(await manager());
  const headers = { authorization: `Bearer ${key}` };
  for (const method of ["GET", "DELETE", "PUT"]) assert.equal((await request(method, "/mcp", { headers })).status, 405, method);
  assert.equal((await ask(key, { headers: { "sec-fetch-site": "cross-site" } })).status, 403);
  assert.equal(api.calls.length, 0);
  // Some look here for a way to sign in. The sign-in page would confuse them.
  for (const path of ["oauth-protected-resource", "oauth-protected-resource/mcp", "oauth-authorization-server"]) {
    const res = await get(`/.well-known/${path}`);
    assert.deepEqual([res.status, typeof res.json], [404, "object"], path);
  }
});

test("who says that a new password wasn't theirs ends the connections too", async () => {
  await setConfig({ two_factor_auth: false });
  const person = await manager();
  const changed = await patch(`/api/v1/users/${person.uid}/reset-password`, { password: "somebody else's choice", current: PASSWORD }, { as: person });
  assert.equal(changed.status, 200);
  const { key } = await connect(changed.cookies.e_ses_val);
  const token = (await mailTo(person.email)).at(-1).body.match(/\/account\/not-me\/([\w-]+)/)[1];
  assert.equal((await ask(key)).status, 200);
  assert.equal((await post("/api/v1/users/account/password/not-me", { token })).status, 200);
  assert.equal((await ask(key)).status, 401);
});
