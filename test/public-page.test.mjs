// The page of a device for people without an account, as a phone gets it.
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { ROLE, createUser, get, post, setConfig, sql, stack } from "./support/app.mjs";
import "./support/lib.mjs";
import { pretendApi } from "./support/pretend-api.mjs";

const KEY = "abcdefgh23456789";
const SHOWN = {
  title: "The river <b>here</b>",
  about: "First line\nAsk at the school </script><script>alert(1)</script>",
  zone: "Asia/Kathmandu",
  heard: Date.now() - 3 * 60_000,
  silent: false,
  readings: [
    { id: "aaaaaaaaaa", name: "Water level", unit: "m", decimals: 2, show: "line", value: 1.234, at: Date.now() - 3 * 60_000 },
    { id: "bbbbbbbbbb", name: "Udan", unit: "mm", decimals: 1, show: "bar", value: null, at: null },
    { id: "cccccccccc", name: "Battery", unit: "V", decimals: 1, show: "number", value: 3.9, at: Date.now() - 5 * 60 * 60_000 },
  ],
};
const HISTORY = { range: "day", on: null, before: "2026-12-31", after: null, zone: "Asia/Kathmandu", step: "reading", overTime: "average", at: [1], to: [2], value: [1], low: null, high: null, whole: null };
let api, answer;
const says = (body, status = 200) => (_req, res) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
before(async () => (api = await pretendApi((...a) => answer(...a))));
beforeEach(() => {
  api.calls.length = 0;
  answer = (req, res) => says(req.url.includes("history") ? HISTORY : SHOWN)(req, res);
});
after(() => api.close());

describe("a public page", { concurrency: false }, () => {
  test("has its values without scripts, and without signing in", async () => {
    const { status, text, setCookie } = await get(`/public/${KEY}`);
    assert.equal(status, 200);
    const body = text.slice(text.indexOf("<body"), text.indexOf("<script", text.indexOf("<body")));
    for (const one of ["The river &lt;b>here&lt;/b>", "First line\nAsk at the school", "Water level", "1.23 m", "Udan", "Not measured lately", "3.9 V", "5 hours ago", "3 minutes ago", "GMT+5:45"]) assert.ok(body.includes(one), `${one} isn't there`);
    assert.ok(!text.includes("<script>alert(1)"), "what an admin writes is never run");
    assert.match(text, /<title>The river &lt;b>here&lt;\/b><\/title>/);
    assert.deepEqual(setCookie, []);
  });

  test("the API hears which page it is, and never who looks", async () => {
    const admin = await createUser({ role: ROLE.ADMIN });
    await get(`/public/${KEY}?token=x`, { as: admin });
    await get(`/public/${KEY}/now`, { as: admin });
    await get(`/public/${KEY}/history?reading=aaaaaaaaaa&range=week&on=2026-12-01&device=x&user=y`, { as: admin });
    const calls = api.calls.filter(({ url }) => url.includes("publicpages"));
    assert.equal(calls.length, 3);
    for (const { url, method, headers } of calls) {
      assert.equal(method, "GET");
      assert.ok(!url.includes(KEY), "an address ends up in a log");
      const session = jwt.verify(headers.authentication.replace(/^Bearer /, ""), stack.secret);
      assert.deepEqual(Object.keys(session).sort(), ["exp", "iat", "page"]);
      assert.equal(session.page, KEY);
      assert.ok(session.exp - session.iat <= 60);
      assert.equal(headers.cookie, undefined);
    }
    assert.equal(new URL(calls[2].url, "http://x").search, "?reading=aaaaaaaaaa&range=week&on=2026-12-01");
  });

  test("everybody gets the same page, and nothing of this install is in it", async () => {
    const admin = await createUser({ role: ROLE.ADMIN });
    const [{ site_name }] = await sql`select site_name from config where key = 'Similie'`;
    await setConfig({ application_url: "https://inside.example.test", site_name: "The name inside" });
    const [theirs, mine] = [await get(`/public/${KEY}`), await get(`/public/${KEY}`, { as: admin })];
    await setConfig({ site_name });
    for (const { text } of [theirs, mine])
      for (const never of [admin.email, admin.name, admin.uid, "inside.example.test", "The name inside", "Command Center", "similie", "Similie", "site.webmanifest", "googletagmanager", "/signin"])
        assert.ok(!text.includes(never), `${never} is in it`);
    // Another page still says what this is.
    assert.match((await get("/signin")).text, /Command Center/);
  });

  test("search engines and other sites are kept out of it", async () => {
    for (const path of [`/public/${KEY}`, `/public/${KEY}/now`, `/public/${KEY}/history?reading=aaaaaaaaaa&range=day`, "/public/nothing-here"]) {
      const res = await fetch(stack.app + path);
      assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow", path);
      assert.equal(res.headers.get("referrer-policy"), "no-referrer", path);
      assert.match(res.headers.get("cache-control") ?? "private", /private|no-store/, path);
    }
    assert.match((await get(`/public/${KEY}`)).text, /<meta name="robots" content="noindex, nofollow"/);
    assert.equal((await fetch(`${stack.app}/signin`)).headers.get("x-robots-tag"), null);
  });

  test("a closed page says so kindly, and doesn't ask anybody to sign in", async () => {
    answer = says({ message: "Not Found" }, 404);
    const closed = await get(`/public/${KEY}`);
    assert.equal(closed.status, 404);
    assert.match(closed.text, /This page isn't there/);
    assert.match(closed.text, /Ask the people who gave you this one/);
    assert.equal((await get(`/public/${KEY}/now`)).status, 404);
    answer = says({ message: "a secret reason" }, 500);
    const broken = await get(`/public/${KEY}`);
    assert.equal(broken.status, 503);
    assert.match(broken.text, /This page can't be shown now/);
    assert.ok(!broken.text.includes("secret reason"));
  });

  test("an address that can't be one never reaches the API", async () => {
    for (const key of ["short", `${KEY}x`, "ABCDEFGH23456789", "..%2F..%2Fusers%2Fx", "%00", KEY.replace("a", "'")]) {
      const { status } = await get(`/public/${key}`);
      assert.ok([400, 404].includes(status), `${key}: ${status}`);
      assert.ok([400, 404].includes((await get(`/public/${key}/now`)).status), key);
    }
    assert.equal(api.calls.filter(({ url }) => url.includes("publicpages")).length, 0);
  });

  test("it can only be read", async () => {
    for (const path of [`/public/${KEY}/now`, `/public/${KEY}/history`]) assert.ok([403, 405].includes((await post(path, {})).status), path);
    assert.equal(api.calls.length, 0);
  });
});

test("what is moved goes one place, and the ends stay", async () => {
  const { moved, isOld, pageAddress } = await import("../src/lib/public-page.ts");
  const list = ["a", "b", "c"];
  assert.deepEqual(moved(list, 1, -1), ["b", "a", "c"]);
  assert.deepEqual(moved(list, 1, 1), ["a", "c", "b"]);
  assert.deepEqual([moved(list, 0, -1), moved(list, 2, 1)], [list, list]);
  assert.deepEqual(list, ["a", "b", "c"]);
  const HOUR = 60 * 60_000;
  assert.deepEqual([isOld({ at: 0 }, HOUR), isOld({ at: 0 }, HOUR + 1), isOld({ at: null }, HOUR * 9), isOld({ at: 5 }, null)], [false, true, false, false]);
  assert.equal(pageAddress("https://x.example", KEY), `https://x.example/public/${KEY}`);
});
