// The app as it is released. The other tests use the development server, which
// makes pages in another way.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { createUser, PASSWORD, ROLE, setConfig, stack } from "./support/app.mjs";
import { pretendApi } from "./support/pretend-api.mjs";

const root = new URL("..", import.meta.url).pathname;
const copy = mkdtempSync(join(tmpdir(), "hyphen-production-"));
let app;
after(() => {
  app?.kill("SIGKILL");
  rmSync(copy, { recursive: true, force: true });
});

const vite = (...args) => [process.execPath, [join(root, "node_modules/vite/bin/vite.js"), ...args]];
const env = { PATH: process.env.PATH, HOME: copy, NODE_ENV: "production", NODE_OPTIONS: "--max-old-space-size=4096", PUBLIC_API_URL: "", PUBLIC_GA_TRACKING_ID: "", DATABASE_URL: stack.database, REDIS_CONFIG_URL: stack.redis, JWT_CLIENT_SECRET: stack.secret, SIBLING_API_URL: `${stack.api}/api/v2/`, AWS_ENDPOINT_URL: stack.mailbox, AWS_REGION: "us-east-1", AWS_ACCESS_KEY_ID: "test", AWS_SECRET_ACCESS_KEY: "test", AWS_EC2_METADATA_DISABLED: "true" };
const freePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

test("a page has short headers, because proxies such as NGINX refuse more than 4 KB", async () => {
  const leave = new Set(["node_modules", ".git", ".svelte-kit", "phone", "test", "build"]);
  for (const name of readdirSync(root)) if (!leave.has(name) && !name.startsWith(".env")) cpSync(join(root, name), join(copy, name), { recursive: true });
  symlinkSync(join(root, "node_modules"), join(copy, "node_modules"));
  const built = spawnSync(...vite("build"), { cwd: copy, env, encoding: "utf8", maxBuffer: 1e8 });
  assert.equal(built.status, 0, built.stderr.slice(-1500));

  const url = `http://127.0.0.1:${await freePort()}`;
  let log = "";
  app = spawn(...vite("preview", "--host", "127.0.0.1", "--port", new URL(url).port, "--strictPort"), { cwd: copy, env });
  for (const stream of [app.stdout, app.stderr]) stream.on("data", (d) => (log += d));
  for (let i = 0; i < 100 && !(await fetch(`${url}/signin`).catch(() => null))?.ok; i++) await new Promise((r) => setTimeout(r, 100));

  await setConfig({ two_factor_auth: false });
  const user = await createUser({ role: ROLE.ADMIN });
  const entered = await fetch(`${url}/api/v1/users/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identifier: user.username, password: PASSWORD }) });
  assert.equal(entered.status, 200, log.slice(-800));
  const cookie = entered.headers.getSetCookie().map((one) => one.split(";")[0]).join("; ");

  const sizeOf = ({ headers }) => [...headers].reduce((sum, [name, value]) => sum + name.length + value.length + 4, 0);
  assert.ok(sizeOf(entered) < 4000, `signing in: ${sizeOf(entered)} bytes`);
  for (const path of ["/signin", "/", "/devices", "/users", "/admin/settings", "/about"]) {
    const page = await fetch(url + path, { headers: path === "/signin" ? {} : { cookie }, redirect: "manual" });
    assert.equal(page.status, 200, `${path} ${log.slice(-500)}`);
    assert.ok(sizeOf(page) < 2000, `${path}: ${sizeOf(page)} bytes`);
    // They are still asked for early, from the page itself.
    const [head] = (await page.text()).split("</head>");
    assert.ok(head.match(/<link rel="modulepreload" href="[^"]+">/g)?.length > 5, path);
  }

  // A public page is for a phone with a slow connection. One import of "$lib" makes it seven times as heavy.
  const shown = { title: "The river", about: null, zone: "UTC", heard: null, silent: true, readings: [] };
  const api = await pretendApi((_req, res) => res.setHeader("content-type", "application/json").end(JSON.stringify(shown)));
  try {
    const page = await fetch(`${url}/public/abcdefgh23456789`);
    const text = await page.text();
    assert.equal(page.status, 200, log.slice(-500));
    assert.ok(sizeOf(page) < 2000, `${sizeOf(page)} bytes`);
    const weigh = async (kind) => {
      const links = [...text.matchAll(/<link[^>]+>/g)].map(([link]) => link).filter((link) => link.includes(`rel="${kind}"`));
      const files = [...new Set(links.map((link) => new URL(/href="([^"]+)"/.exec(link)[1], page.url).href))];
      assert.ok(files.length > 0, kind);
      const sizes = await Promise.all(files.map(async (file) => gzipSync(Buffer.from(await (await fetch(file)).arrayBuffer())).length));
      return sizes.reduce((sum, size) => sum + size, 0) / 1024;
    };
    const [scripts, styles] = [await weigh("modulepreload"), await weigh("stylesheet")];
    assert.ok(scripts < 95, `${scripts.toFixed(0)} KB of scripts`);
    assert.ok(styles < 50, `${styles.toFixed(0)} KB of styles`);
    assert.ok(!text.includes("Command Center"));
  } finally {
    await api.close();
  }
});
