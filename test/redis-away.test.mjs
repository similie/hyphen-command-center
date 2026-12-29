// Redis restarts now and then. Nobody should notice more than a short wait.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createUser, get, stack } from "./support/app.mjs";

const redis = (what) => fetch(`${stack.redisDoor}/${what}`);
after(() => redis("open"));

test("while Redis is away people get an error soon, and stay signed in", async () => {
  const as = await createUser();
  assert.equal((await get("/about", { as })).status, 200);

  await redis("shut");
  const start = Date.now();
  const page = await get("/about", { as });
  assert.equal(page.status, 503, `${page.status} ${page.location}`);
  assert.ok(Date.now() - start < 5000, "it doesn't wait forever");
  assert.deepEqual(page.setCookie, [], "the session is still theirs");
  assert.equal((await get("/signin")).status, 200, "the settings come from the database");
  assert.ok(Date.now() - start < 7000, "one wait is enough");

  await redis("open");
  for (let i = 0; i < 50 && (await get("/about", { as })).status !== 200; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal((await get("/about", { as })).status, 200);
});
