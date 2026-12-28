// Small decisions that need no running app.
import assert from "node:assert/strict";
import { test } from "node:test";
import { changesTo, clashes } from "../src/lib/utils/clashes.ts";
import { quietSince } from "../src/lib/utils/quiet.ts";
import { maskEmail, suggestUsername } from "../src/lib/utils/sign-in.ts";

const NOW = Date.parse("2026-12-28T10:00:00Z");
const ago = (minutes, limit = 15) => ({ lastTouched: new Date(NOW - minutes * 60_000).toISOString(), limit });

test("devices that stop together point at the broker", () => {
  assert.equal(quietSince([ago(20), ago(22), ago(30)], NOW), NOW - 20 * 60_000);
  assert.equal(quietSince([ago(5), ago(20), ago(22), ago(30)], NOW), null, "one still sends");
  assert.equal(quietSince([ago(20), ago(22)], NOW), null, "two can be chance");
  assert.equal(quietSince([ago(20), ago(300), ago(900)], NOW), null, "they stopped one after another");
  assert.equal(quietSince([], NOW), null);
  assert.equal(quietSince([{ limit: 15 }, { lastTouched: null, limit: 15 }], NOW), null, "nothing was ever heard");
});

test("devices that report once an hour are not quiet in between", () => {
  assert.equal(quietSince([ago(40, 90), ago(45, 90), ago(50, 90)], NOW), null);
  assert.equal(quietSince([ago(95, 90), ago(120, 90), ago(150, 90)], NOW), NOW - 95 * 60_000);
});

test("only what two people changed differently is a clash", () => {
  const before = { name: "Ayung", notes: "Left bank", lat: null };
  assert.deepEqual(clashes(before, { notes: "Gate code" }, { ...before, notes: "New antenna" }), ["notes"]);
  assert.deepEqual(clashes(before, { notes: "Gate code" }, before), [], "nobody else changed it");
  assert.deepEqual(clashes(before, { notes: "Gate code" }, { ...before, name: "River" }), [], "they changed something else");
  assert.deepEqual(clashes(before, { notes: "Same" }, { ...before, notes: "Same" }), [], "they made the same change");
  assert.deepEqual(clashes(before, { notes: "" }, { ...before, notes: null }), [], "empty is empty");
  assert.deepEqual(clashes({ lat: "-8.5" }, { lat: -8.6 }, { lat: -8.5 }), [], "a number and its text are the same");
});

test("lists are compared by what is in them, not by how the database orders it", () => {
  const before = { name: "Temperature", sources: [{ key: "t", profile: "p" }] };
  const again = { name: "Temperature", sources: [{ profile: "p", key: "t" }] };
  assert.deepEqual(changesTo(before, again), {});
  assert.deepEqual(changesTo(before, { ...again, name: "Air" }), { name: "Air" });
  const more = { sources: [...again.sources, { profile: "q", key: "temp" }] };
  assert.deepEqual(changesTo(before, more), more);
  assert.deepEqual(clashes(before, more, again), [], "nobody else changed it");
  assert.deepEqual(clashes(before, more, { ...again, sources: [] }), ["sources"]);
});

test("a suggested username is long enough, an address is hidden", () => {
  assert.equal(suggestUsername("someone.long@example.org"), "someone.long");
  assert.match(suggestUsername("mo@example.org"), /^mo\d{6}$/);
  assert.equal(suggestUsername(undefined), "");
  assert.equal(maskEmail("person@example.org"), "p•••@example.org");
});
