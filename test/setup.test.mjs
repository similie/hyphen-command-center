// The first person of a new install. Each test here has an app and an empty
// database of its own, because the shared one has people in it.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { utimes } from "node:fs/promises";
import { connect, createServer } from "node:net";
import postgres from "postgres";
import { sql, stack } from "./support/app.mjs";

const root = new URL("..", import.meta.url).pathname;
const running = new Set();
after(async () => {
  for (const child of running) child.kill("SIGKILL");
  for (const db of opened) await db.end();
});
const opened = [];
const until = async (what, check, seconds = 40) => {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const found = await Promise.resolve().then(check).catch(() => undefined);
    if (found) return found;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`${what} did not happen`);
};
const freePort = () =>
  new Promise((resolve) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
const urlOf = (name) => stack.database.replace(/[^/]+$/, name);
const databaseFor = (name) => {
  const db = postgres(urlOf(name), { max: 2, onnotice: () => {} });
  opened.push(db);
  return db;
};
/** The app on this database. `log` is all it said. */
const start = async (name, redis, address = stack.redis) => {
  const port = await freePort();
  const app = { url: `http://127.0.0.1:${port}`, log: "" };
  const child = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "dev", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: root,
    env: { PATH: process.env.PATH, HOME: "/nonexistent", DATABASE_URL: urlOf(name), REDIS_CONFIG_URL: address.replace(/\d+$/, String(redis)), JWT_CLIENT_SECRET: stack.secret, PUBLIC_API_URL: "http://127.0.0.1:9/api/v2/", SIBLING_API_URL: "http://127.0.0.1:9/api/v2/", PUBLIC_GA_TRACKING_ID: "", NO_COLOR: "1", AWS_ENDPOINT_URL: stack.mailbox, AWS_ACCESS_KEY_ID: "test", AWS_SECRET_ACCESS_KEY: "test", AWS_REGION: "us-east-1", AWS_EC2_METADATA_DISABLED: "true" },
  });
  running.add(child);
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (d) => (app.log += d));
  app.stop = () => new Promise((r) => (running.delete(child), child.on("exit", r), child.kill("SIGKILL")));
  const signal = () => AbortSignal.timeout(60_000);
  app.get = (path, cookie = "") => fetch(app.url + path, { signal: signal(), redirect: "manual", headers: { cookie } });
  app.post = (path, body) => fetch(app.url + path, { signal: signal(), method: "POST", redirect: "manual", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  await until("The app", () => app.get("/api/v1/users/session"));
  return app;
};
const codeIn = ({ log }) => log.match(/Setup code: ([A-Z0-9-]+)/)?.[1];
const person = (values = {}) => ({ name: "Ada First", email: "ada@example.test", username: "ada.first", password: "a password they chose", siteName: "River Watch", applicationURL: "https://fleet.example.test", ...values });

test("a new install belongs to whoever has the code from its log", async () => {
  const name = `setup_${randomUUID().slice(0, 8)}`;
  await sql.unsafe(`create database ${name}`);
  const db = databaseFor(name);
  const first = await start(name, 3);
  const before = await until("A code in the log", () => codeIn(first));
  // Stopping before anybody was there must not leave it half done.
  await first.stop();
  const app = await start(name, 3);
  const code = await until("A code in the log", () => codeIn(app));
  assert.notEqual(code, before, "an old log doesn't open it");
  assert.ok(code.replaceAll("-", "").length >= 12);
  assert.doesNotMatch(app.log, /Bootstrap failed|password/i);
  assert.equal((await db`select count(*)::int as n from "user"`)[0].n, 0, "nobody made up");

  const [settings, ...more] = await db`select * from config`;
  assert.equal(more.length, 0);
  assert.equal(settings.location, null);
  assert.deepEqual(settings.coordinates, {});

  for (const path of ["/", "/signin", "/account", "/account/forgot-password", "/users", "/about"]) {
    const res = await app.get(path);
    assert.deepEqual([res.status, res.headers.get("location")], [303, "/setup"], path);
  }
  const page = await app.get("/setup");
  assert.equal(page.status, 200);
  assert.ok(!(await page.text()).includes(code), "the page doesn't give it away");

  // Nobody gets in first another way.
  const uid = randomUUID();
  await db`insert into registration (uid, name, email, verified, active) values (${uid}, 'Early', 'early@example.test', true, true)`;
  assert.equal((await app.post("/api/v1/users/account/complete", { uid, name: "Early", username: "early.bird", password: "a password they chose" })).status, 401);

  const say = (body) => app.post("/api/v1/users/account/setup", body);
  for (const wrong of [undefined, "", "AAAA-AAAA-AAAA", before, 7, null, { length: 14 }]) assert.equal((await say({ ...person(), code: wrong })).status, 403, String(wrong));
  for (const wrong of [{ name: " " }, { email: "ada" }, { username: "ada" }, { password: "short" }, { siteName: "" }, { siteName: "x".repeat(65) }, { applicationURL: "javascript:alert(1)" }, { applicationURL: "fleet" }]) {
    const res = await say({ ...person(wrong), code });
    assert.equal(res.status, 400, JSON.stringify(wrong));
    assert.ok((await res.json()).message, "it says what is wrong");
  }
  assert.equal((await db`select count(*)::int as n from "user"`)[0].n, 0);

  // Two at once. It is typed without care for capitals and dashes.
  const typed = ` ${code.toLowerCase().replaceAll("-", " ")} `;
  const answers = await Promise.all([say({ ...person(), code: typed, applicationURL: "https://fleet.example.test/signin?x=1" }), say({ ...person({ name: "Bob Second", email: "bob@example.test", username: "bob.second" }), code })]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409]);
  const people = await db`select name, email, username, role, active, reset_password from "user"`;
  assert.equal(people.length, 1);
  const won = answers.find(({ status }) => status === 200);
  assert.deepEqual([people[0].role, people[0].active, people[0].reset_password], [5, true, false]);
  assert.ok(!JSON.stringify(await won.json()).includes("$2"), "no password in the answer");
  const [now] = await db`select site_name, application_url from config`;
  assert.deepEqual(now, { site_name: "River Watch", application_url: "https://fleet.example.test" });

  // They are in, with the new settings, and nobody can do it again.
  const session = won.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  assert.equal((await app.get("/users", session)).status, 200);
  assert.match(await (await app.get("/about", session)).text(), /River Watch/);
  assert.equal((await app.get("/setup")).headers.get("location"), "/");
  assert.equal((await app.get("/signin")).status, 200);
  assert.equal((await say({ ...person({ email: "eve@example.test", username: "eve.third" }), code })).status, 409);
  await db`delete from verification_token`;
  await db`delete from "user"`;
  assert.equal((await say({ ...person(), code })).status, 409, "also when everybody was removed by hand");
});

test("the code in the log stays the right one while a developer changes a file", async () => {
  const name = `setup_${randomUUID().slice(0, 8)}`;
  await sql.unsafe(`create database ${name}`);
  const app = await start(name, 6);
  const code = await until("A code in the log", () => codeIn(app));
  const file = `${root}src/lib/server/db/query/setup.ts`;
  const now = new Date();
  await utimes(file, now, now);
  await until("The reload", () => /reload|setup\.ts/.test(app.log.slice(app.log.indexOf(code))));
  assert.equal((await app.post("/api/v1/users/account/setup", { ...person(), code })).status, 200);
  await app.stop();
});

test("a database that is later than the app is no problem", async () => {
  const name = `setup_${randomUUID().slice(0, 8)}`;
  const app = await start(name, 4);
  assert.equal(codeIn(app), undefined);
  await sql.unsafe(`create database ${name}`);
  const code = await until("A code in the log", () => codeIn(app));
  assert.equal((await app.post("/api/v1/users/account/setup", { ...person(), code })).status, 200);
});

test("the app waits for Redis, and then has one code that works", async () => {
  const name = `setup_${randomUUID().slice(0, 8)}`;
  await sql.unsafe(`create database ${name}`);
  const port = await freePort();
  const real = new URL(stack.redis);
  const late = createServer((from) => {
    const to = connect(+real.port, real.hostname);
    from.pipe(to).pipe(from);
    for (const side of [from, to]) side.on("error", () => (from.destroy(), to.destroy()));
  });
  setTimeout(() => late.listen(port, "127.0.0.1"), 4000);
  const app = await start(name, 5, `redis://127.0.0.1:${port}/0`);
  const code = await until("A code in the log", () => codeIn(app));
  assert.equal((await app.post("/api/v1/users/account/setup", { ...person(), code })).status, 200);
  assert.equal(app.log.match(/Setup code:/g).length, 1);
  await app.stop();
  late.close();
});
