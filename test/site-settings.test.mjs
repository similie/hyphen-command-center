// The settings page: it sends only what changed, and never what an install didn't choose.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newValues, settingsOf } from "../src/lib/site-settings.ts";
import { joined, matching, MOST_KEPT, startOf } from "../src/lib/stream.ts";

const config = { id: 1, siteName: "Rivers", applicationURL: "https://a.example", applicationApi: "https://a.example/api", twoFactorAuth: true, publicSite: false, defaultRole: 5, mapSource: null, logos: { nav: "/similie-sm.png", darkNav: "/similie-sm-dark.png", header: "/favicon.png" } };

test("nothing changed is nothing to save, also with settings from an older version", () => {
  assert.deepEqual(newValues(config, settingsOf(config)), {});
  assert.deepEqual(newValues({ id: 1 }, settingsOf({ id: 1 })), {});
  assert.equal(settingsOf(config).defaultRole, 2, "nobody gets more than Visitor by signing up");
  assert.equal(settingsOf(config).logo, "", "the old logos were nobody's choice");
});

test("only what somebody changed is sent, without the spaces around it", () => {
  assert.deepEqual(newValues(config, { ...settingsOf(config), siteName: " Lakes ", publicSite: true }), { siteName: "Lakes", publicSite: true });
  assert.deepEqual(newValues(config, { ...settingsOf(config), logo: "https://a.example/l.png" }).logos, { nav: "https://a.example/l.png", darkNav: "", header: "/favicon.png" });
});

const message = (id, more = {}) => ({ id, topic: `Hy/Post/Weather/${id}`, text: '{"t":21.5}', at: 0, identity: id, ...more });

test("the list of messages has each once, newest first, and stays small", () => {
  assert.deepEqual(joined([message("b")], [message("a"), message("b")]).map(({ id }) => id), ["b", "a"]);
  assert.equal(joined([], Array.from({ length: 2 * MOST_KEPT }, (_, i) => message(String(i)))).length, MOST_KEPT);
  const latest = [
    { device: { id: "1", identity: "one" }, message: { topic: "x", receivedAt: "2026-12-29T01:00:00Z", content: { t: 1 } } },
    { device: { id: "2", identity: "two" }, message: null },
    { device: { id: "3", identity: "three" }, message: { topic: "y", receivedAt: "2026-12-29T02:00:00Z", content: null } },
  ];
  assert.deepEqual(startOf(latest).map(({ identity, text }) => [identity, text]), [["three", "null"], ["one", '{"t":1}']]);
});

test("a search looks at the device, the site, the topic and the values, for every word", () => {
  const all = [message("a"), message("b", { text: '{"bat":3}' })], names = ({ id }) => [id === "a" ? "Ayung river" : "Seine quay", undefined];
  const find = (words) => matching(all, words, names).map(({ id }) => id);
  assert.deepEqual(find("  "), ["a", "b"]);
  assert.deepEqual(find("RIVER 21.5"), ["a"]);
  assert.deepEqual(find("weather bat"), ["b"]);
  assert.deepEqual(find("river bat"), []);
});
