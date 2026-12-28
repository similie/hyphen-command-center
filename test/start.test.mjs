import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import jwt from "jsonwebtoken";
import { ROLE, createUser, get } from "./support/app.mjs";

const root = new URL("..", import.meta.url).pathname;
/** Starts the app with these settings and waits until it stops or is up. */
const start = (env) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "dev", "--host", "127.0.0.1", "--port", "0"], {
      cwd: root,
      env: { PATH: process.env.PATH, HOME: "/nonexistent", DATABASE_URL: "postgres://nobody@127.0.0.1:9/none", REDIS_CONFIG_URL: "redis://127.0.0.1:9", PUBLIC_API_URL: "http://127.0.0.1:9", PUBLIC_GA_TRACKING_ID: "", NO_COLOR: "1", ...env },
    });
    let output = "";
    const seen = (d) => {
      output += d;
      if (/Local:/.test(output)) child.kill("SIGKILL");
    };
    child.stdout.on("data", seen);
    child.stderr.on("data", seen);
    setTimeout(() => child.kill("SIGKILL"), 15000).unref();
    child.on("exit", (code) => resolve({ code, output }));
  });

test("the app doesn't start without a secret for sessions", async () => {
  const all = await Promise.all([{}, { JWT_CLIENT_SECRET: "" }, { JWT_CLIENT_SECRET: "  " }].map(start));
  for (const { code, output } of all) {
    assert.equal(code, 1, output.slice(-300));
    assert.match(output, /JWT_CLIENT_SECRET is missing/);
  }
});

test("a session signed with a published secret is refused", async () => {
  const user = await createUser({ role: ROLE.ADMIN });
  for (const secret of ["your-session-secret", "your_jwt_secret", "replace_with_strong_secret", ""]) {
    const token = secret
      ? jwt.sign({ uid: user.uid, user, code: true }, secret, { expiresIn: "1h" })
      : jwt.sign({ uid: user.uid, user, code: true }, null, { algorithm: "none", expiresIn: "1h" });
    assert.equal((await get(`/api/v1/users/${user.uid}`, { as: token })).status, 401, secret);
  }
});

test("the compose file has no passwords in it", () => {
  const compose = readFileSync(`${root}/docker-compose.yml`, "utf8");
  const values = [...compose.matchAll(/^\s*-?\s*[A-Z_]*(?:PASSWORD|SECRET)[A-Z_]*\s*[:=]\s*(.*)$/gm)].map((m) => m[1]);
  assert.ok(values.length >= 4);
  for (const value of values) assert.match(value, /^"?\$\{/, value);
  assert.doesNotMatch(compose, /:\/\/[^:\s$]+:[^$@\s]+@/, "a password in an address");
});
