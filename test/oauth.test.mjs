// Programs such as Claude and Experts sign in for a person, by OAuth 2.1.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import jwt from "jsonwebtoken";
import { appLog, createUser, del, get, hashOf, mailTo, PASSWORD, patch, post, put, redis, request, ROLE, setConfig, sql, stack, tokenFor } from "./support/app.mjs";
import { pretendApi } from "./support/pretend-api.mjs";

const HERE = "https://hyphen.example.test";
const RESOURCE = `${HERE}/mcp`;
const BACK = "https://assistant.example.test/callback";
let api;
let answer;
const said = (req, res) => res.setHeader("content-type", "application/json").end(req.url.includes("agents/rules") ? '{"control":true,"stopped":false,"orders":10,"looks":60}' : req.url.endsWith("/mcp") ? '{"jsonrpc":"2.0","id":1,"result":{}}' : "[]");
before(async () => (api = await pretendApi((...a) => answer(...a))));
beforeEach(async () => {
  answer = said;
  api.calls.length = 0;
  await setConfig({ application_url: `${HERE}/`, two_factor_auth: false });
  for await (const keys of redis.scanIterator({ MATCH: "*tries:register*" })) for (const key of [keys].flat()) await redis.del(key);
});
after(() => api.close());

const manager = (values) => createUser({ role: ROLE.MANAGER, ...values });
const form = (path, values, headers = {}) =>
  fetch(stack.app + path, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams(values) }).then(async (res) => ({ status: res.status, headers: res.headers, json: await res.json() }));
const register = (values = {}) => post("/oauth/register", { client_name: "Assistant", redirect_uris: [BACK], token_endpoint_auth_method: "none", ...values });
const program = async (values) => {
  const res = await register(values);
  assert.equal(res.status, 201, res.text);
  return res.json;
};
/** What a program makes up before it sends a person here. */
const proof = () => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};
const question = (client, challenge, values = {}) => {
  const all = { response_type: "code", client_id: client.client_id, redirect_uri: BACK, state: "their state", code_challenge: challenge, code_challenge_method: "S256", resource: RESOURCE, ...values };
  return `?${new URLSearchParams(Object.entries(all).filter(([, value]) => value !== undefined))}`;
};
const YES = { name: "Assistant", may: "look", sites: null, days: 365 };
const letIn = (as, ask, settings = {}) => post("/api/v1/agents/sign-ins", { ask, settings: { ...YES, ...settings } }, { as });
/** Everything until the program has its code. */
const codeFor = async (person, client, { settings, ...values } = {}) => {
  const { verifier, challenge } = proof();
  const res = await letIn(person, question(client, challenge, values), settings);
  assert.equal(res.status, 200, res.text);
  const to = new URL(res.json.to);
  return { to, code: to.searchParams.get("code"), verifier };
};
const exchange = (client, { code, verifier }, values = {}) =>
  form("/oauth/token", { grant_type: "authorization_code", client_id: client.client_id, code, code_verifier: verifier, redirect_uri: BACK, resource: RESOURCE, ...values });
const renew = (client, token, values = {}) => form("/oauth/token", { grant_type: "refresh_token", client_id: client.client_id, refresh_token: token, ...values });
const signIn = async (person, client, options) => {
  const { status, json } = await exchange(client, await codeFor(person, client, options));
  assert.equal(status, 200, JSON.stringify(json));
  return json;
};
const ask = (token) => post("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" }, { headers: { authorization: `Bearer ${token}` } });
const agentsOf = async (as) => (await get("/api/v1/agents", { as })).json;
/** What the page gets to show. It is drawn in the browser. */
const shown = async (asked, as) => {
  const { status, text, location } = await get(`/oauth/approve${asked}`, { as });
  assert.equal(status, 200, `sent on to ${location}`);
  const word = (name) => {
    const found = text.match(new RegExp(`[{,]${name}:("(?:[^"\\\\]|\\\\.)*"|true|false|void 0)`))?.[1];
    return !found || found === "void 0" ? undefined : JSON.parse(found);
  };
  return { text, ...Object.fromEntries(["wrong", "back", "program", "host", "here", "notYou"].map((name) => [name, word(name)])) };
};
const refusal = async (promise, code, status = 400) => {
  const res = await promise;
  assert.deepEqual([res.status, res.json.error, typeof res.json.error_description], [status, code, "string"], JSON.stringify(res.json));
  return res;
};

test("a program finds out by itself how to sign in", async () => {
  const first = await fetch(`${stack.app}/mcp`, { method: "POST" });
  assert.equal(first.status, 401);
  const where = first.headers.get("www-authenticate").match(/^Bearer resource_metadata="([^"]+)"$/)[1];
  assert.equal(where, `${HERE}/.well-known/oauth-protected-resource/mcp`);
  const about = await get(where.slice(HERE.length));
  assert.deepEqual([about.json.resource, about.json.authorization_servers], [RESOURCE, [HERE]]);
  assert.deepEqual((await get("/.well-known/oauth-protected-resource")).json, about.json);

  const { json } = await get("/.well-known/oauth-authorization-server");
  assert.equal(json.issuer, HERE);
  for (const name of ["authorization", "token", "registration", "revocation"]) assert.ok(json[`${name}_endpoint`].startsWith(`${HERE}/oauth/`), name);
  assert.deepEqual(json.code_challenge_methods_supported, ["S256"]);
  // One that isn't there is a short no, and not the sign-in page.
  for (const path of ["openid-configuration", "constructor", "oauth-authorization-server/else"]) {
    const res = await get(`/.well-known/${path}`);
    assert.deepEqual([res.status, typeof res.json], [404, "object"], path);
  }
  assert.match((await fetch(`${stack.app}/mcp`, { method: "POST", headers: { authorization: `Bearer hyphen_a_${"x".repeat(43)}` } })).headers.get("www-authenticate"), /error="invalid_token"/);
});

test("somebody lets it in, and it comes in as that person", async () => {
  const [person, client] = [await manager(), await program()];
  const site = randomUUID();
  const { to, code, verifier } = await codeFor(person, client, { settings: { name: "My assistant", may: "safe", sites: [site], days: 30 } });
  assert.equal(to.origin + to.pathname, BACK);
  assert.deepEqual([to.searchParams.get("state"), to.searchParams.get("iss")], ["their state", HERE]);
  assert.deepEqual(await agentsOf(person), [], "nothing before the program picks it up");

  const { status, json, headers } = await exchange(client, { code, verifier });
  assert.equal(status, 200, JSON.stringify(json));
  assert.deepEqual([json.token_type, json.expires_in, headers.get("cache-control")], ["Bearer", 3600, "no-store"]);
  const [agent] = await agentsOf(person);
  assert.deepEqual([agent.name, agent.may, agent.sites, agent.program, agent.ending, agent.signedIn], ["My assistant", "safe", [site], "Assistant", null, true]);
  assert.ok(Math.abs(Date.parse(agent.expiresAt) - Date.now() - 30 * 86_400_000) < 60_000);

  assert.equal((await ask(json.access_token)).status, 200);
  const session = jwt.verify(api.calls.at(-1).headers.authentication.replace("Bearer ", ""), stack.secret);
  assert.deepEqual([session.uid, session.agent], [person.uid, { id: agent.uid, name: "My assistant", may: "safe", sites: [site] }]);
  // The one to renew with opens nothing, and neither does the code.
  for (const other of [json.refresh_token, code]) assert.equal((await ask(other)).status, 401);

  // Nobody can read any of them out of the database or the log.
  const all = JSON.stringify([await sql`select * from agent_code`, await sql`select * from agent_token`, await sql`select * from agent`, await agentsOf(person), await appLog()]);
  for (const secret of [code, verifier, json.access_token, json.refresh_token]) assert.ok(!all.includes(secret));
  assert.ok(all.includes(hashOf(json.access_token)));
});

test("a code works once, for the one that asked, and not for long", async () => {
  const [person, client, other] = [await manager(), await program(), await program()];
  const wrong = [
    [client, { code_verifier: proof().verifier }],
    [client, { code_verifier: "short" }],
    [client, { redirect_uri: `${BACK}/else` }],
    [other, {}],
  ];
  for (const [who, values] of wrong) await refusal(exchange(who, await codeFor(person, client), values), "invalid_grant");
  await refusal(exchange(client, await codeFor(person, client), { resource: "https://elsewhere.test/mcp" }), "invalid_target");
  await refusal(exchange(client, { code: "made up", verifier: proof().verifier }), "invalid_grant");
  assert.deepEqual(await agentsOf(person), []);

  const late = await codeFor(person, client);
  await sql`update agent_code set expires_at = now() - interval '1 second' where hash = ${hashOf(late.code)}`;
  await refusal(exchange(client, late), "invalid_grant");

  // When a code comes back, two have it, so what the first one got ends too.
  const twice = await codeFor(person, client);
  const { json } = await exchange(client, twice);
  assert.equal((await ask(json.access_token)).status, 200);
  await refusal(exchange(client, twice), "invalid_grant");
  assert.equal((await ask(json.access_token)).status, 401);
  await refusal(renew(client, json.refresh_token), "invalid_grant");
  assert.equal((await agentsOf(person))[0].signedIn, false);

  const both = await codeFor(person, client);
  const results = await Promise.all([exchange(client, both), exchange(client, both)]);
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 400]);
});

test("access runs out after an hour, and the program renews it by itself", async () => {
  const [person, client] = [await manager(), await program()];
  const first = await signIn(person, client);
  await sql`update agent_token set expires_at = now() - interval '1 second' where hash = ${hashOf(first.access_token)}`;
  assert.equal((await ask(first.access_token)).status, 401);
  const second = (await renew(client, first.refresh_token, { resource: RESOURCE })).json;
  assert.equal((await ask(second.access_token)).status, 200);
  assert.notEqual(second.refresh_token, first.refresh_token);
  // Two parts of a program can ask at the same time.
  const beside = await renew(client, first.refresh_token);
  assert.equal(beside.status, 200);
  for (const token of [second.access_token, beside.json.access_token]) assert.equal((await ask(token)).status, 200);
  assert.equal((await agentsOf(person)).length, 1);

  // Later it is an old one that somebody else has too.
  await sql`update agent_token set used_at = now() - interval '2 minutes' where hash = ${hashOf(first.refresh_token)}`;
  await refusal(renew(client, first.refresh_token), "invalid_grant");
  assert.equal((await ask(second.access_token)).status, 401);
  await refusal(renew(client, second.refresh_token), "invalid_grant");
});

test("an answer that got lost doesn't lock a program out", async () => {
  const [person, client] = [await manager(), await program()];
  const first = await signIn(person, client);
  assert.equal((await renew(client, first.refresh_token)).status, 200, "it never arrives");
  await sql`update agent_token set used_at = now() - interval '2 days' where hash = ${hashOf(first.refresh_token)}`;
  const again = await renew(client, first.refresh_token);
  assert.equal(again.status, 200);
  assert.equal((await ask(again.json.access_token)).status, 200);
});

test("it never lasts longer than its person said, or than that person is a manager", async () => {
  const [person, client] = [await manager(), await program()];
  const { access_token, refresh_token } = await signIn(person, client);
  await sql`update "user" set role = 2 where uid = ${person.uid}`;
  assert.equal((await ask(access_token)).status, 403);
  await refusal(renew(client, refresh_token), "invalid_grant");
  await sql`update "user" set role = 3 where uid = ${person.uid}`;

  await sql`update agent set expires_at = now() + interval '10 minutes' where person = ${person.uid}`;
  const short = await renew(client, refresh_token);
  assert.ok(short.json.expires_in > 500 && short.json.expires_in <= 600, short.json.expires_in);
  await sql`update agent set expires_at = now() - interval '1 second' where person = ${person.uid}`;
  assert.equal((await ask(short.json.access_token)).status, 401);
  await refusal(renew(client, short.json.refresh_token), "invalid_grant");

  // Somebody can stop being a manager between the yes and the program.
  const next = await manager();
  const got = await codeFor(next, client);
  await sql`update "user" set role = 2 where uid = ${next.uid}`;
  await refusal(exchange(client, got), "invalid_grant");
});

test("ending it here or there ends it, with what still waits for a device", async () => {
  const [person, client] = [await manager(), await program()];
  const held = () => api.calls.filter(({ method }) => method === "DELETE").map(({ url }) => url);
  const first = await signIn(person, client);
  const [here] = await agentsOf(person);
  assert.equal((await del(`/api/v1/agents/${here.uid}`, {}, { as: person })).status, 200);
  assert.equal((await ask(first.access_token)).status, 401);
  await refusal(renew(client, first.refresh_token), "invalid_grant");
  assert.deepEqual(held(), [`/api/v2/agents/${here.uid}/orders`]);

  // Experts says it with the access token, others with the one to renew with.
  for (const kind of ["access_token", "refresh_token"]) {
    api.calls.length = 0;
    const got = await signIn(person, client);
    const [there] = await agentsOf(person);
    const other = await program();
    assert.equal((await form("/oauth/revoke", { client_id: other.client_id, token: got[kind] })).status, 200);
    assert.equal((await ask(got.access_token)).status, 200, "another program can't end it");
    assert.equal((await form("/oauth/revoke", { client_id: client.client_id, token: got[kind] })).status, 200);
    assert.equal((await ask(got.access_token)).status, 401);
    assert.deepEqual(await agentsOf(person), []);
    assert.deepEqual(held(), [`/api/v2/agents/${there.uid}/orders`]);
    const session = jwt.verify(api.calls.at(-1).headers.authentication.replace("Bearer ", ""), stack.secret);
    assert.equal(session.uid, person.uid);
  }
  assert.equal((await form("/oauth/revoke", { client_id: client.client_id, token: "made up" })).status, 200);
});

test("letting the same program in again changes that agent", async () => {
  const [person, client] = [await manager(), await program()];
  const first = await signIn(person, client, { settings: { may: "all" } });
  const [agent] = await agentsOf(person);
  const second = await signIn(person, client, { settings: { name: "Only looks now", may: "look", days: null } });
  const now = await agentsOf(person);
  assert.deepEqual(now.map(({ uid, name, may, expiresAt }) => [uid, name, may, expiresAt]), [[agent.uid, "Only looks now", "look", null]]);
  assert.deepEqual(api.calls.filter(({ method }) => method === "DELETE").map(({ url }) => url), [`/api/v2/agents/${agent.uid}/orders`]);
  for (const { access_token } of [first, second]) assert.equal((await ask(access_token)).status, 200);
  // Somebody else has an agent of their own from the same program.
  const other = await manager();
  await signIn(other, client);
  assert.equal((await agentsOf(other)).length, 1);
  assert.equal((await agentsOf(person)).length, 1);
});

test("nobody is sent to an address that the program didn't name", async () => {
  const person = await manager();
  const { challenge } = proof();
  const bad = ["http://assistant.example.test/callback", "javascript:alert(1)", "data:text/html,x", "https://a:b@example.test/", "https://example.test/#x", "cursor://callback", "", null, 5];
  for (const address of bad) await refusal(register({ redirect_uris: [address] }), "invalid_redirect_uri");
  for (const list of [undefined, [], "https://x.test", Array(11).fill(BACK).map((one, i) => one + i)]) await refusal(register({ redirect_uris: list }), "invalid_redirect_uri");

  const client = await program();
  for (const address of ["https://elsewhere.test/callback", `${BACK}/`, `${BACK}?x=1`, `${BACK}.evil.test`, "javascript:alert(1)", undefined]) {
    const res = await letIn(person, question(client, challenge, { redirect_uri: address }));
    assert.equal(res.status, 400, address);
    const page = await shown(question(client, challenge, { redirect_uri: address }), person);
    assert.match(page.wrong, /didn't name before/);
    assert.equal(page.back, undefined, "there is nowhere to go back to");
  }
  const twice = `${question(client, challenge)}&redirect_uri=${encodeURIComponent("https://elsewhere.test/")}`;
  assert.equal((await letIn(person, twice)).status, 400);

  // On somebody's own computer any port will do, and nothing else may differ.
  const local = await program({ redirect_uris: ["http://localhost:3118/callback"] });
  for (const [address, status] of [["http://localhost:50123/callback", 200], ["http://localhost/callback", 200], ["http://127.0.0.1:3118/callback", 400], ["http://localhost:3118/else", 400], ["https://localhost:3118/callback", 400]]) {
    assert.equal((await letIn(person, question(local, challenge, { redirect_uri: address }))).status, status, address);
  }
});

test("a program that asks in another way hears why, after a click", async () => {
  const [person, client] = [await manager(), await program()];
  const { challenge } = proof();
  const cases = [
    [{ response_type: "token" }, "unsupported_response_type"],
    [{ code_challenge: undefined }, "invalid_request"],
    [{ code_challenge_method: "plain" }, "invalid_request"],
    [{ resource: "https://elsewhere.test/mcp" }, "invalid_target"],
  ];
  for (const [values, code] of cases) {
    const page = await shown(question(client, challenge, values), person);
    assert.ok(page.wrong && page.back.startsWith(`${BACK}?`));
    const back = new URL(page.back).searchParams;
    assert.deepEqual([back.get("error"), back.get("state"), back.get("iss")], [code, "their state", HERE]);
    assert.equal((await letIn(person, question(client, challenge, values))).status, 400);
  }
});

test("the page to say yes is for managers, and comes back after signing in", async () => {
  const client = await program({ client_name: "<b>Bad</b>\n\u202Ename" });
  assert.equal(client.client_name, "<b>Bad</b> name");
  const asked = question(client, proof().challenge);
  // The first page only goes on, so that the browser says who is signed in.
  const first = await get(`/oauth/authorize${asked}&x="><script>`);
  assert.equal(first.status, 200);
  assert.ok(!first.text.includes("<script>"));
  const next = first.text.match(/content="0;url=([^"]+)"/)[1].replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
  assert.ok(next.startsWith("/oauth/approve?response_type=code&client_id="));

  const stranger = await get(next);
  assert.equal(stranger.status, 303);
  const to = new URL(stranger.location, stack.app);
  assert.deepEqual([to.pathname, to.searchParams.get("next")], ["/signin", next]);

  const person = await manager();
  const page = await shown(asked, person);
  assert.deepEqual([page.program, page.host, page.here, page.wrong, page.notYou], ["<b>Bad</b> name", "assistant.example.test", false, undefined, undefined]);
  assert.equal(new URL(page.back).searchParams.get("error"), "access_denied");
  assert.ok(!page.text.includes("<b>Bad</b>"));
  const { headers } = await fetch(`${stack.app}/oauth/approve${asked}`, { headers: { cookie: `e_ses_val=${tokenFor(person)}` } });
  assert.match(headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.deepEqual([headers.get("x-frame-options"), headers.get("referrer-policy")], ["DENY", "no-referrer"]);

  const visitor = await createUser({ role: ROLE.VISITOR });
  assert.equal((await shown(asked, visitor)).notYou, true);
  assert.equal((await letIn(visitor, asked)).status, 401);
  assert.equal((await letIn(undefined, asked)).status, 401);
  const elsewhere = { headers: { "sec-fetch-site": "cross-site" }, as: person };
  assert.equal((await post("/api/v1/agents/sign-ins", { ask: asked, settings: YES }, elsewhere)).status, 403);
  for (const settings of [{ may: "everything" }, { name: "" }, { sites: [] }, { days: 5000 }]) assert.equal((await letIn(person, asked, settings)).status, 400);
});

test("a program with a secret has to know it", async () => {
  const person = await manager();
  const basic = (id, secret) => ({ authorization: `Basic ${Buffer.from(`${encodeURIComponent(id)}:${encodeURIComponent(secret)}`).toString("base64")}` });
  for (const method of ["client_secret_post", "client_secret_basic", undefined]) {
    const client = await program({ token_endpoint_auth_method: method });
    assert.equal(client.token_endpoint_auth_method, method ?? "client_secret_basic");
    assert.match(client.client_secret, /^hyphen_s_[\w-]{43}$/);
    const got = await codeFor(person, client);
    await refusal(exchange(client, got), "invalid_client", 401);
    await refusal(exchange(client, got, { client_secret: "wrong" }), "invalid_client", 401);
    const values = { grant_type: "authorization_code", code: got.code, code_verifier: got.verifier, redirect_uri: BACK };
    const { json, status } =
      method === "client_secret_post" ? await exchange(client, got, { client_secret: client.client_secret }) : await form("/oauth/token", values, basic(client.client_id, client.client_secret));
    assert.equal(status, 200, JSON.stringify(json));
    await refusal(renew(client, json.refresh_token), "invalid_client", 401);
    assert.equal((await renew(client, json.refresh_token, { client_secret: client.client_secret })).status, 200);
    const [row] = await sql`select * from agent_program where uid = ${client.client_id}`;
    assert.equal(row.secret_hash, hashOf(client.client_secret));
  }
  await refusal(exchange({ client_id: randomUUID() }, { code: "x", verifier: "x" }), "invalid_client", 401);
  await refusal(form("/oauth/token", {}, { authorization: "Basic %%%" }), "invalid_client", 401);
});

test("the address for programs only takes what it knows", async () => {
  const client = await program();
  await refusal(form("/oauth/token", { client_id: client.client_id, grant_type: "password" }), "unsupported_grant_type");
  await refusal(post("/oauth/token", { client_id: client.client_id }), "invalid_request");
  const twice = await fetch(`${stack.app}/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `client_id=${client.client_id}&client_id=${client.client_id}` });
  assert.equal(twice.status, 400);
  await refusal(register({ token_endpoint_auth_method: "private_key_jwt" }), "invalid_client_metadata");
  await refusal(register({ grant_types: ["client_credentials"] }), "invalid_client_metadata");
  for (const path of ["token", "register", "revoke"]) assert.equal((await get(`/oauth/${path}`)).status, 405, path);

  // Asking for an ID costs nothing, so there is a limit to it.
  const answers = [];
  for (let i = 0; i < 40; i++) answers.push((await post("/oauth/register", { redirect_uris: [BACK], token_endpoint_auth_method: "none" }, { headers: { "x-forwarded-for": "203.0.113.9" } })).status);
  assert.deepEqual([answers[0], answers.at(-1)], [201, 429]);
});

test("programs that nobody lets in are forgotten, and others stay", async () => {
  const person = await manager();
  const [unused, used, recent] = [await program(), await program(), await program()];
  await signIn(person, used);
  await sql`update agent_program set created_at = now() - interval '40 days', used_at = null where uid in (${unused.client_id}, ${used.client_id})`;
  await program();
  const left = await sql`select uid from agent_program where uid in (${unused.client_id}, ${used.client_id}, ${recent.client_id})`;
  assert.deepEqual(left.map(({ uid }) => uid).sort(), [used.client_id, recent.client_id].sort());
});

test("people make a client ID for programs that ask for one", async () => {
  const PATH = "/api/v1/agents/programs";
  const [person, other, boss, visitor] = await Promise.all([manager(), manager(), createUser({ role: ROLE.USER_MANAGER }), createUser({ role: ROLE.VISITOR })]);
  const made = await post(PATH, { name: "Night watch", addresses: [BACK] }, { as: person });
  assert.equal(made.status, 200, made.text);
  const { program: own, secret } = made.json;
  assert.deepEqual([own.name, own.addresses, own.person.uid], ["Night watch", [BACK], person.uid]);
  const list = async (as) => (await get(PATH, { as })).json;
  assert.deepEqual(await list(person), [own]);
  assert.deepEqual(await list(other), []);
  assert.ok((await list(boss)).some(({ uid }) => uid === own.uid));
  assert.ok(!JSON.stringify(await list(person)).includes(secret));
  assert.equal((await get(PATH, { as: visitor })).status, 401);
  assert.equal((await post(PATH, { name: "x", addresses: [BACK] }, { as: visitor })).status, 401);
  for (const values of [{ name: "", addresses: [BACK] }, { name: "x", addresses: [] }, { name: "x", addresses: ["http://example.test"] }]) assert.equal((await post(PATH, values, { as: person })).status, 400);

  // Anybody who may connect agents can use it, and each has an agent of their own.
  const client = { client_id: own.uid };
  const tokens = [];
  for (const who of [person, other]) {
    const { json, status } = await exchange(client, await codeFor(who, client), { client_secret: secret });
    assert.equal(status, 200);
    tokens.push(json.access_token);
  }
  assert.equal((await del(`${PATH}/${own.uid}`, {}, { as: other })).status, 404);
  api.calls.length = 0;
  assert.equal((await del(`${PATH}/${own.uid}`, {}, { as: person })).status, 200);
  for (const token of tokens) assert.equal((await ask(token)).status, 401);
  const asked = api.calls.filter(({ method }) => method === "DELETE").map(({ headers }) => jwt.verify(headers.authentication.replace("Bearer ", ""), stack.secret).uid);
  assert.deepEqual(asked.sort(), [person.uid, other.uid].sort());
  assert.equal((await del(`${PATH}/${own.uid}`, {}, { as: person })).status, 404);
});

test("who says that a new password wasn't theirs shuts programs out too", async () => {
  const [person, client] = [await manager(), await program()];
  const changed = await patch(`/api/v1/users/${person.uid}/reset-password`, { password: "somebody else's choice", current: PASSWORD }, { as: person });
  const session = changed.cookies.e_ses_val;
  const got = await signIn(session, client);
  const waiting = await codeFor(session, client);
  const token = (await mailTo(person.email)).at(-1).body.match(/\/account\/not-me\/([\w-]+)/)[1];
  assert.equal((await post("/api/v1/users/account/password/not-me", { token })).status, 200);
  assert.equal((await ask(got.access_token)).status, 401);
  await refusal(renew(client, got.refresh_token), "invalid_grant");
  await refusal(exchange(client, waiting), "invalid_grant");
});

test("an agent that signs in can be changed like any other", async () => {
  const [person, client] = [await manager(), await program()];
  const { access_token } = await signIn(person, client);
  const [agent] = await agentsOf(person);
  const res = await put(`/api/v1/agents/${agent.uid}`, { name: "Changed", may: "all", sites: null }, { as: person });
  assert.deepEqual([res.status, res.json.name, res.json.may, res.json.program], [200, "Changed", "all", "Assistant"]);
  assert.equal(res.json.expiresAt, agent.expiresAt);
  assert.equal((await ask(access_token)).status, 200);
  assert.equal((await request("POST", "/api/v1/agents/sign-ins", { as: person })).status, 400);
});

test("who is signed in but doesn't exist any more signs in again", async () => {
  const client = await program();
  const asked = question(client, proof().challenge);
  for (const change of ["gone", "blocked"]) {
    const person = await manager();
    if (change === "gone") await sql`delete from "user" where uid = ${person.uid}`;
    else await sql`update "user" set active = false where uid = ${person.uid}`;
    const page = await get(`/oauth/approve${asked}`, { as: person });
    assert.equal(page.status, 303, change);
    const to = new URL(page.location, stack.app);
    assert.deepEqual([to.pathname, to.searchParams.get("next")], ["/signin", `/oauth/approve${asked}`]);
    assert.equal(page.cookies.e_ses_val, "", "the old session is forgotten");
    // Also when that happened while the page was open, and with a key.
    for (const res of [await letIn(person, asked), await post("/api/v1/agents", YES, { as: person })]) {
      assert.equal(res.status, 401, res.text);
      assert.equal(res.cookies.e_ses_val, "");
    }
  }
});
