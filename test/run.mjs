// Runs the server tests against the real app, with nothing live in reach.
//
//   node test/run.mjs                    every test
//   node test/run.mjs test/users.test.mjs    one file
//   node test/run.mjs --serve            keep the app up; other runs reuse it
//
// It starts a throwaway Postgres and Redis in Docker, a pretend Amazon SES and
// the app on random local ports, then removes them. The app gets only the
// settings written below: no .env file, no AWS profile, no home folder.
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, globSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { door } from "./support/door.mjs";
import { startMailbox } from "./support/mailbox.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const stackFile = join(root, "node_modules", ".hyphen-test-stack.json");
const args = process.argv.slice(2);
const serve = args.includes("--serve");
const files = args.filter((a) => !a.startsWith("--"));

for (const name of [".env", ".env.local"]) {
  if (existsSync(join(root, name))) {
    console.error(`${name} exists here. Vite would load it, so the tests could reach real services. Stopping.`);
    process.exit(2);
  }
}

const runTests = (stack) =>
  new Promise((resolve) => {
    const list = files.length ? files : globSync("test/*.test.mjs", { cwd: root }).sort();
    spawn(process.execPath, ["--test", "--test-concurrency=1", ...list], {
      cwd: root,
      stdio: "inherit",
      env: { PATH: process.env.PATH, HYPHEN_TEST_STACK: JSON.stringify(stack) },
    }).on("exit", (code) => resolve(code ?? 1));
  });

if (!serve && existsSync(stackFile)) {
  const stack = JSON.parse(readFileSync(stackFile, "utf8"));
  if (await fetch(stack.app).then(() => true, () => false)) process.exit(await runTests(stack));
}

const id = `hyphen-test-${process.pid}`;
const home = mkdtempSync(join(tmpdir(), "hyphen-test-"));
const docker = (...a) => execFileSync("docker", a, { encoding: "utf8" }).trim();
const started = [];
let app, mailbox;

const container = (name, port, ...rest) => {
  const full = `${id}-${name}`;
  docker("run", "-d", "--rm", "--pull=never", "--name", full, "-p", `127.0.0.1::${port}`, ...rest);
  started.push(full);
  return docker("port", full, String(port)).split("\n")[0].split(":").pop();
};
const freePort = () =>
  new Promise((resolve) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
const until = async (what, check, seconds = 40) => {
  const end = Date.now() + seconds * 1000;
  let last;
  while (Date.now() < end) {
    try {
      if (await check()) return;
    } catch (e) {
      last = e;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${what} did not start: ${last?.message ?? "timed out"}`);
};

let stopping;
const stop = () =>
  (stopping ??= (async () => {
    // Another run may be keeping its own app up.
    if (serve) rmSync(stackFile, { force: true });
    app?.kill("SIGKILL");
    await mailbox?.close();
    for (const name of started) {
      try {
        docker("rm", "-f", name);
      } catch {}
    }
    rmSync(home, { recursive: true, force: true });
  })());
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop().then(() => process.exit(130)));

let code = 1;
try {
  const pgPort = container("db", 5432, "--tmpfs", "/var/lib/postgresql/data", "-e", "POSTGRES_PASSWORD=test", "postgres:16-alpine");
  const redisPort = container("redis", 6379, "redis:7-alpine");
  const database = `postgres://postgres:test@127.0.0.1:${pgPort}/postgres`;
  const redis = `redis://127.0.0.1:${redisPort}/1`;
  const redisDoor = await door(redisPort);
  mailbox = await startMailbox();

  const sql = postgres(database, { max: 1, onnotice: () => {} });
  await until("Postgres", () => sql`select 1`);

  const port = await freePort();
  // Nothing listens here, unless a test puts a pretend API on it.
  const api = `http://127.0.0.1:${await freePort()}`;
  const url = `http://127.0.0.1:${port}`;
  const secret = "test-only-secret-test-only-secret-0123456789";
  app = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "dev", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      PATH: process.env.PATH,
      HOME: home,
      DATABASE_URL: database,
      REDIS_CONFIG_URL: `redis://127.0.0.1:${redisDoor.port}/1`,
      JWT_CLIENT_SECRET: secret,
      ENV_SECRET_KEY: secret,
      PUBLIC_API_URL: "http://127.0.0.1:9/api/v2/", // nothing listens here
      SIBLING_API_URL: `${api}/api/v2/`,
      PUBLIC_GA_TRACKING_ID: "",
      AWS_ENDPOINT_URL: mailbox.url,
      AWS_ACCESS_KEY_ID: "test",
      AWS_SECRET_ACCESS_KEY: "test",
      AWS_REGION: "us-east-1",
      AWS_EC2_METADATA_DISABLED: "true",
      AWS_CONFIG_FILE: "/dev/null",
      AWS_SHARED_CREDENTIALS_FILE: "/dev/null",
    },
  });
  const log = [];
  for (const stream of [app.stdout, app.stderr])
    stream.on("data", (d) => {
      log.push(d.toString());
      mailbox.appLog.push(d.toString());
      if (process.env.VERBOSE) process.stderr.write(d);
    });
  app.on("exit", () => stopping || console.error("The app stopped:\n" + log.slice(-40).join("")));

  // The first request loads the server code, which creates the tables and the
  // first records of a new install.
  await until("The app", async () => (await fetch(`${url}/api/v1/users/session`)).ok).catch((e) => {
    throw new Error(`${e.message}\n${log.slice(-40).join("")}`);
  });
  await until("The first records", async () => (await sql`select count(*)::int as n from ${sql("license_agreements")}`)[0].n > 0).catch((e) => {
    throw new Error(`${e.message}\n${log.slice(-40).join("")}`);
  });

  // Somebody sets it up, as on a real install, and leaves again: every test
  // makes the people it needs.
  const setupCode = () => log.join("").match(/Setup code: (\S+)/)?.[1];
  await until("The setup", setupCode);
  const admin = { name: "First Admin", email: "first@example.test", username: "first.admin", password: "only for this test", siteName: "Hyphen", applicationURL: "http://localhost:5173" };
  const done = await fetch(`${url}/api/v1/users/account/setup`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...admin, code: setupCode() }) });
  if (!done.ok) throw new Error(`The setup failed: ${await done.text()}`);
  await sql`delete from verification_token`;
  await sql`delete from "user"`;
  await sql.end();

  const stack = { app: url, api, database, redis, redisDoor: redisDoor.control, mailbox: mailbox.url, secret };
  if (serve) {
    writeFileSync(stackFile, JSON.stringify(stack));
    console.log("Test app is up. Stop it with Ctrl+C.");
    await new Promise((r) => app.on("exit", r));
  } else {
    code = await runTests(stack);
  }
} catch (e) {
  console.error(e.message);
} finally {
  await stop();
}
process.exit(code);
