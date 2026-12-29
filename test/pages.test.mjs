import assert from "node:assert/strict";
import { test } from "node:test";
import { ROLE, appLog, createUser, get, stack } from "./support/app.mjs";
import { pretendApi } from "./support/pretend-api.mjs";

const NOWHERE = "/devices/00000000-0000-4000-8000-000000000000";
const production = !!stack.production;

test("each kind of error page has its own status", async () => {
  const user = await createUser();
  for (const code of [400, 401, 403, 404, 500]) assert.equal((await get(`/error/${code}`, { as: user })).status, code);
  assert.equal((await get("/error/teapot", { as: user })).status, 404);
  assert.equal((await get("/no/such/page", { as: user })).status, 404);
  assert.equal((await get("/no/such/page")).location, "/signin", "a stranger signs in first");
});

test("a missing device is not found, a broken API is an error", async () => {
  const user = await createUser();
  let answer = (res) => res.writeHead(404, "Not Found").end("{}");
  const api = await pretendApi((req, res) => (req.url.includes("/devices/") ? answer(res) : res.writeHead(200, { "content-type": "application/json" }).end("[]")));
  try {
    assert.equal((await get(NOWHERE, { as: user })).status, 404);
    assert.equal((await get("/devices/not-an-id", { as: user })).status, 404);
    // This is how the API says it.
    answer = (res) => res.writeHead(204).end();
    assert.equal((await get(NOWHERE, { as: user })).status, 404);
    answer = (res) => res.writeHead(500, "Internal Server Error").end("{}");
    assert.equal((await get(NOWHERE, { as: user })).status, 500);
  } finally {
    await api.close();
  }
});

test("an unexpected error shows a reference that is in the log too", { skip: production && "only in development" }, async () => {
  const { status, text } = await get("/design/states/broken", { as: await createUser() });
  assert.equal(status, 500);
  const [, reference] = text.match(/Reference ([0-9A-F]{4}-[0-9A-F]{4})/) ?? [];
  assert.ok(reference, "no reference");
  const log = await appLog();
  assert.match(log, new RegExp(`Reference ${reference}, GET .*states/broken`));
  assert.match(log, /breaks on purpose/);
  assert.doesNotMatch(text, /on purpose/, "the reason stays on the server");
});

test("links that ran out still open a page that helps", async () => {
  for (const path of ["/account/forgot-password/an-old-link", "/account/not-me/an-old-link", "/account/signup", "/account/signup?uid=nothing"]) assert.equal((await get(path)).status, 200, path);
  for (const uid of ["nothing", "00000000-0000-4000-8000-000000000000"]) assert.match((await get(`/api/v1/users/account/verify/${uid}`)).location, /^\/account\/signup$/);
});

test("the pages for developers are only for them", async () => {
  const user = await createUser();
  for (const path of ["/design", "/design/states", "/design/emails"]) assert.equal((await get(path, { as: user })).status, production ? 404 : 200, path);
});

test("the 403 page opens the page itself once a role allows it", async () => {
  const [visitor, admin] = [await createUser(), await createUser({ role: ROLE.ADMIN })];
  const page = "/error/403?for=/admin/settings";
  assert.equal((await get(page, { as: visitor })).status, 403);
  assert.equal((await get(page)).status, 403);
  assert.equal((await get(page, { as: admin })).location, "/admin/settings");
  for (const other of ["", "https://elsewhere.example", "//elsewhere.example", "/nowhere"]) {
    const res = await get(`/error/403?for=${encodeURIComponent(other)}`, { as: admin });
    assert.deepEqual([res.status, res.location], [403, null], other);
  }
});
