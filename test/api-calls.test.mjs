// The browser reaches the API through Command Center, which adds the session.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createServer, request as rawRequest } from "node:http";
import { after, before, beforeEach, test } from "node:test";
import jwt from "jsonwebtoken";
import { appLog, createUser, get, mailTo, PASSWORD, patch, post, put, redis, request, ROLE, setConfig, stack, tokenFor } from "./support/app.mjs";
import { pretendApi } from "./support/pretend-api.mjs";

let api;
let answer;
const json = (req, res) => res.setHeader("content-type", "application/json").end('[{"id":1}]');
before(async () => (api = await pretendApi((...a) => answer(...a))));
beforeEach(() => ((answer = json), (api.calls.length = 0)));
after(() => api.close());

/** Sends a path exactly as written. fetch would tidy it up first. */
const exactly = (path, token, headers = {}) =>
  new Promise((resolve, reject) => {
    const { hostname, port } = new URL(stack.app);
    const req = rawRequest({ hostname, port, path, headers: { cookie: `e_ses_val=${token}`, ...headers } }, (res) => {
      const parts = [];
      res.on("data", (d) => parts.push(d)).on("end", () => resolve({ status: res.statusCode, text: Buffer.concat(parts).toString() }));
    });
    req.on("error", reject).end();
  });

test("scripts in a page can't read the session", async () => {
  const hidden = (res, what) => {
    const set = res.setCookie.filter((c) => c.startsWith("e_ses_val="));
    assert.equal(set.length, 1, what);
    assert.match(set[0], /; HttpOnly/i, what);
    assert.match(set[0], /; SameSite=Strict/i, what);
    const token = res.cookies.e_ses_val;
    assert.ok(!res.text.includes(token), `${what}: not in the answer either`);
    return token;
  };
  await setConfig({ two_factor_auth: false });
  const user = await createUser();
  const token = hidden(await post("/api/v1/users/login", { identifier: user.username, password: PASSWORD }), "signing in");
  hidden(await patch(`/api/v1/users/${user.uid}/profile`, { name: "New Name" }, { as: token }), "saving a profile");
  hidden(await patch(`/api/v1/users/${user.uid}/reset-password`, { password: "another good password", current: PASSWORD }, { as: token }), "a new password");
  const old = tokenFor(await createUser(), { expiresIn: "2m" });
  hidden(await get("/api/v1/users/session", { as: old }), "a session that is running out");
  for (const path of ["/about", "/about/__data.json", "/devices"]) {
    const as = tokenFor(await createUser());
    assert.ok(!(await get(path, { as })).text.includes(as), path);
  }

  await setConfig({ two_factor_auth: true });
  const other = await createUser();
  const step = await post("/api/v1/users/login", { identifier: other.username, password: PASSWORD });
  const code = (await mailTo(other.email))[0].body.match(/\b\d{5}\b/)[0];
  hidden(await post("/api/v1/users/account/otp/verify", { code }, { cookies: step.cookies }), "entering the code");
});

test("a call reaches the API unchanged, with the session and nothing else", async () => {
  const user = await createUser({ role: ROLE.MANAGER });
  const token = tokenFor(user);
  const cookies = { "s-trusted-browser": "keep-this-here" };
  const headers = { authentication: "Bearer from-the-page", authorization: "Bearer from-the-page", "x-forwarded-host": "evil.test" };
  const where = `where=${encodeURIComponent('{"name":{"contains":"a b+c/d"}}')}&limit=5`;
  for (const [method, path, body] of [
    ["GET", `devices/?${where}`],
    ["GET", "devices/count"],
    ["GET", "devices/stream-batch/50"],
    ["GET", "devices/a%2Fb%20c"],
    ["POST", "devices/", { name: "River — Díli" }],
    ["PUT", "devices/1", { name: "x" }],
    ["PATCH", "devices/1", { name: "x" }],
    ["DELETE", "devices/", { id: 1 }],
  ]) {
    api.calls.length = 0;
    const res = await request(method, `/api/v2/${path}`, { as: token, cookies, headers, body });
    assert.equal(res.status, 200, `${method} ${path}`);
    assert.deepEqual(res.json, [{ id: 1 }]);
    const [call] = api.calls;
    assert.equal(api.calls.length, 1);
    assert.equal(`${call.method} ${call.url}`, `${method} /api/v2/${path}`);
    assert.equal(call.body, body ? JSON.stringify(body) : "");
    assert.equal(call.headers.authentication, `Bearer ${token}`);
    if (body) assert.equal(call.headers["content-type"], "application/json");
    for (const name of ["cookie", "authorization", "x-forwarded-host", "origin"]) assert.equal(call.headers[name], undefined, name);
  }
});

test("a firmware file reaches the API byte for byte", async () => {
  const as = await createUser({ role: ROLE.USER_MANAGER });
  const file = randomBytes(3_200_000);
  const sent = await fetch(`${stack.app}/api/v2/firmware/file`, {
    method: "POST",
    headers: { cookie: `e_ses_val=${tokenFor(as)}`, "content-type": "application/octet-stream" },
    body: file,
  });
  assert.equal(sent.status, 200);
  const [call] = api.calls;
  assert.equal(call.url, "/api/v2/firmware/file");
  assert.equal(call.headers["content-type"], "application/octet-stream");
  assert.ok(call.bytes.equals(file));
});

test("only someone who is signed in gets through", async () => {
  const user = await createUser();
  await setConfig({ two_factor_auth: true });
  const noCode = tokenFor(user, {}, { code: undefined });
  const ended = tokenFor(user, {}, { issued: Date.now() - 5000 });
  assert.equal((await get("/api/v2/devices/", { as: ended })).status, 200);
  await redis.set(`session-valid-after:${user.uid}`, String(Date.now() - 1000));
  const forged = jwt.sign({ uid: user.uid, user, code: true }, "some other secret", { expiresIn: "1h" });
  api.calls.length = 0;
  for (const as of [undefined, "nonsense", forged, noCode, ended]) {
    for (const method of ["GET", "POST"]) {
      const res = await request(method, "/api/v2/devices/", { as, headers: { authentication: `Bearer ${tokenFor(await createUser())}` } });
      assert.equal(res.status, 401);
      assert.ok(res.json.message);
    }
  }
  assert.equal(api.calls.length, 0);
});

test("a session that is running out is renewed on the way", async () => {
  await setConfig({ two_factor_auth: false });
  const old = tokenFor(await createUser(), { expiresIn: "2m" });
  const res = await get("/api/v2/devices/", { as: old });
  assert.ok(res.cookies.e_ses_val && res.cookies.e_ses_val !== old);
  assert.equal(res.status, 200);
  assert.equal(api.calls.length, 1);
  assert.equal(api.calls[0].headers.authentication, `Bearer ${res.cookies.e_ses_val}`);
});

test("the API's answer comes back as it was, but can't act as a page of ours", async () => {
  const as = await createUser();
  const file = Buffer.from([0, 1, 2, 250, 251, 252]);
  answer = (req, res) =>
    res
      .writeHead(200, { "content-type": "application/zip", "content-disposition": 'attachment; filename="a.zip"', "set-cookie": "e_ses_val=from-the-api" })
      .end(file);
  const res = await fetch(`${stack.app}/api/v2/devices/artifacts/1/2`, { headers: { cookie: `e_ses_val=${tokenFor(as)}` } });
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), file);
  assert.equal(res.headers.get("content-type"), "application/zip");
  assert.equal(res.headers.get("content-disposition"), 'attachment; filename="a.zip"');
  assert.equal(res.headers.get("set-cookie"), null);

  answer = (req, res) => res.writeHead(200, { "content-type": "text/html" }).end("<script>steal()</script>");
  const page = await fetch(`${stack.app}/api/v2/x`, { headers: { cookie: `e_ses_val=${tokenFor(as)}` } });
  assert.match(page.headers.get("content-security-policy"), /sandbox(;|$)/);
  assert.equal(page.headers.get("x-content-type-options"), "nosniff");

  for (const status of [400, 403, 404, 500]) {
    answer = (req, res) => res.writeHead(status, { "content-type": "application/json" }).end(`{"message":"because ${status}"}`);
    const refused = await get("/api/v2/devices/", { as });
    assert.deepEqual([refused.status, refused.json], [status, { message: `because ${status}` }]);
  }
  answer = (req, res) => res.writeHead(204).end();
  assert.equal((await request("DELETE", "/api/v2/devices/1", { as })).status, 204);
  answer = (req, res) => res.writeHead(302, { location: "http://evil.test/" }).end();
  assert.equal((await get("/api/v2/devices/", { as })).status, 502, "it doesn't follow the API to another address");
});

test("a firmware build is shown line by line, and stops when the page is closed", { timeout: 8000 }, async () => {
  const as = tokenFor(await createUser({ role: ROLE.MANAGER }));
  const long = "x".repeat(3000);
  let finish;
  let closed;
  const gone = new Promise((resolve) => (closed = resolve));
  answer = (req, res) => {
    res.on("close", closed);
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    res.write(`data: ${long}\n\n`);
    finish = () => res.write("data: second\n\n");
  };
  const stop = new AbortController();
  const res = await fetch(`${stack.app}/api/v2/devices/local-flash`, { method: "POST", signal: stop.signal, headers: { cookie: `e_ses_val=${as}`, "content-type": "application/json", "accept-encoding": "gzip" }, body: "{}" });
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let seen = "";
  const until = async (text) => {
    while (!seen.includes(text)) seen += (await reader.read()).value;
  };
  assert.equal(res.status, 200);
  await until(`${long}\n\n`);
  assert.ok(!seen.includes("second"));
  finish();
  await until("second");
  stop.abort();
  await reader.read().catch(() => {});
  await gone;
});

test("a call can't be sent anywhere but the API", async () => {
  const as = tokenFor(await createUser({ role: ROLE.ADMIN }));
  const elsewhere = [];
  const other = createServer((req, res) => (elsewhere.push(req.url), res.end("other"))).listen(0, "127.0.0.1");
  await new Promise((r) => other.once("listening", r));
  const host = `127.0.0.1:${other.address().port}`;
  for (const path of [`//${host}/x`, `/${host}/x`, `http://${host}/x`, `@${host}/x`, `\\\\${host}\\x`, `%2F%2F${host}/x`, "../secret", "../../secret", "%2e%2e/secret", "%2e%2e/%2e%2e/secret", "..%2f..%2fsecret", "..\\..\\secret", "devices/../../../secret", ".%2e/secret"])
    await exactly(`/api/v2/${path}`, as);
  assert.deepEqual(elsewhere, []);
  assert.deepEqual(api.calls.filter((c) => !c.url.startsWith("/api/v2/")).map((c) => c.url), []);
  other.close();
});

test("another website can't use someone's session", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  const person = await createUser();
  for (const from of ["cross-site", "same-site"]) {
    const headers = { "sec-fetch-site": from };
    for (const res of [
      await post("/api/v2/devices/", { name: "x" }, { as: admin, headers }),
      await request("DELETE", "/api/v2/devices/", { as: admin, body: {}, headers }),
      await put("/api/v1/users", { values: { role: ROLE.ADMIN }, where: { uid: person.uid } }, { as: admin, headers }),
      await post("/signin", {}, { as: admin, headers }),
    ])
      assert.equal(res.status, 403, from);
    assert.equal((await get("/about", { as: admin, headers })).status, 200, "following a link here still works");
  }
  assert.deepEqual(api.calls.filter((c) => c.method !== "GET"), []);
  for (const from of ["same-origin", "none"]) assert.equal((await post("/api/v2/devices/", { name: "x" }, { as: admin, headers: { "sec-fetch-site": from } })).status, 200, from);
  assert.equal((await put("/api/v1/users", { values: { name: "Fine" }, where: { uid: person.uid } }, { as: admin, headers: { "sec-fetch-site": "same-origin" } })).status, 200);
});

test("it says so when the API can't be reached", async () => {
  const as = await createUser();
  await api.close();
  try {
    const res = await get("/api/v2/devices/", { as });
    assert.equal(res.status, 502);
    assert.ok(!res.text.includes(stack.api), "the address is for the log only");
    assert.match(await appLog(), new RegExp(`${stack.api}/api/v2/.*SIBLING_API_URL`));
  } finally {
    api = await pretendApi((...a) => answer(...a));
  }
});

test("each page asks the API as the person who opened it, also when many do at once", async () => {
  answer = async (req, res) => {
    await new Promise((resolve) => setTimeout(resolve, 5 + Math.random() * 60));
    const id = decodeURIComponent(req.url).match(/\/devices\/([\w-]{36})/)?.[1];
    res.setHeader("content-type", "application/json").end(JSON.stringify(id ? { id, name: "River", identity: id } : []));
  };
  const people = await Promise.all(Array.from({ length: 12 }, async () => ({ token: tokenFor(await createUser()), device: randomUUID() })));
  const pages = await Promise.all(people.map(({ token, device }) => get(`/devices/${device}/__data.json`, { as: token })));
  for (const [i, page] of pages.entries()) assert.ok(page.text.includes(people[i].device), page.text.slice(0, 200));
  for (const { token, device } of people) {
    const asked = api.calls.filter((call) => call.url.includes(device));
    assert.deepEqual(asked.map((call) => call.headers.authentication), [`Bearer ${token}`]);
    assert.equal(api.calls.filter((call) => call.url.includes("deviceprofiles") && call.headers.authentication === `Bearer ${token}`).length, 1, "the profiles too");
  }
});

test("the address a device downloads from is the one in the settings, whatever the page says", async () => {
  await setConfig({ application_api: "https://devices.example.test/api/v2/" });
  const as = await createUser({ role: ROLE.MANAGER });
  const order = { deviceId: "station-1", buildId: randomUUID() };
  for (const body of [order, { ...order, host: "https://evil.test/api/v2/" }, { ...order, host: { a: 1 } }]) {
    api.calls.length = 0;
    assert.equal((await post("/api/v2/devices/ota", body, { as })).status, 200);
    assert.deepEqual(JSON.parse(api.calls[0].body), { ...order, host: "https://devices.example.test/api/v2/" });
  }
  const finished = { deviceId: "station-1", firmware: randomUUID() };
  api.calls.length = 0;
  await post("/api/v2/devices/ota", finished, { as });
  assert.deepEqual(JSON.parse(api.calls[0].body), { ...finished, host: "https://devices.example.test/api/v2/" });
  for (const path of ["devices/ota/", "devices//ota", "Devices/OTA", "devices/%6Fta", "devices/x/../ota", "devices/ota?x=1"]) {
    api.calls.length = 0;
    await post(`/api/v2/${path}`, { ...order, host: "https://evil.test/" }, { as });
    for (const call of api.calls) assert.doesNotMatch(call.body, /evil/, path);
  }
  api.calls.length = 0;
  assert.equal((await post("/api/v2/devices/ota", "text", { as })).status, 400);
  assert.equal(api.calls.length, 0);
});
