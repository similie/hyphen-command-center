// What the phone app decides next to a device, and what it keeps and sends later.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDevice } from "../src/lib/field/check.ts";
import { adjustablesOf, readingsOf } from "../src/lib/highlights.ts";
import { offsetFrom, noteCall, noteOffset, startVisit, finishVisit } from "../src/lib/field/visit.ts";
import { ofPerson, sendVisits } from "../src/lib/field/outbox.ts";
import { calledSo, carry, isExpired, KEEP_DAYS, nearest, seenAt, withOffset, withVisits } from "../src/lib/field/bag.ts";

const highlight = (name, sources, more = {}) => ({ id: name, name, unit: "m", decimals: 2, show: "line", position: 0, sources, ...more });
const LEVEL = highlight("Water level", [{ sensor: "s-down", key: "dist", scale: -0.001, ask: "Height of the sensor", noReading: [-9999] }]);
const AIR = highlight("Air temperature", [{ sensor: "s-air", key: "t" }], { unit: "°C", decimals: 1, position: 1 });
const device = (settings = []) => ({
  device: { id: "d1", name: "Ayung river", identity: "e00fce681a2b", profile: "p1" },
  sensors: [{ key: "down:35", sensor: "s-down" }, { key: "air", sensor: "s-air" }],
  settings,
});
const own = (offset) => [{ key: "down:35", nickname: null, overrides: { dist: { offset } } }];
const GOOD = { online: true, network: "cellular", signal: 19, attempts: 0, radio_off: false, stored: 0, sd: true, battery_ok: true, battery_v: 4.06, battery_pct: 92, solar_v: 6.3 };
const payload = (values = { dist: 2800, t: 27.4 }, sent = true) => ({ topic: "Hy/Post/Black", sent, data: { payload: values } });
const check = (status = {}, latest = payload(), more = {}) => checkDevice({ status: { ...GOOD, ...status }, latest, device: device(own(4.2)), highlights: [LEVEL, AIR], ...more });
const row = (result, key) => result.rows.find((one) => one.key === key);
const bad = (result) => result.rows.filter(({ state }) => state === "bad").map(({ key }) => key);

test("a healthy device can be left", () => {
  const result = check();
  assert.deepEqual([result.ready, bad(result)], [true, []]);
  assert.deepEqual(result.rows.map(({ key }) => key), ["network", "battery", "solar", "stored", "card", "sensor down:35", "sensor air"]);
  assert.deepEqual(row(result, "network").text, { id: "Online, cellular, signal {signal} of 31", values: { signal: 19 } });
  assert.equal(result.main.value, 1.4);
});

test("no network, a silent sensor and a low battery need someone", () => {
  assert.deepEqual(bad(check({ online: false, network: "none", signal: 4, attempts: 6 })), ["network"]);
  assert.deepEqual(row(check({ online: false, attempts: 6 }), "network").text, { id: "Trying to connect, attempt {count}", values: { count: 6 } });
  assert.deepEqual(row(check({ online: false, radio_off: true }), "network").text.id, "The radio is off for now, to save the battery");
  assert.deepEqual(bad(check({}, payload({ dist: -9999, t: 27 }))), ["sensor down:35"]);
  assert.deepEqual(bad(check({}, payload({ t: 27 }))), ["sensor down:35"], "it isn't in the message at all");
  assert.deepEqual(bad(check({ battery_pct: 24 })), ["battery"]);
  assert.deepEqual(bad(check({ battery_pct: 24 }, payload(), { limits: { battery: { below: 20 } } })), [], "the profile decides what is low");
  assert.deepEqual(bad(check({ battery_pct: 29 }, payload(), { limits: { battery: { key: "pow.volt", unit: "V", below: 3.6 } } })), ["battery"], "a limit in volts says nothing about percent");
  assert.deepEqual(bad(check({ battery_pct: 3 }, payload(), { limits: { battery: { on: false } } })), [], "nobody wants to hear about it");
  assert.equal(check({ online: false }).ready, false);
  assert.ok(row(check({ online: false }), "network").help.id);
});

test("a device that hasn't measured yet isn't ready, and nothing is guessed", () => {
  const result = checkDevice({ status: {}, latest: undefined, device: device(), highlights: [LEVEL, AIR] });
  assert.deepEqual([result.ready, result.main], [false, undefined]);
  assert.deepEqual(bad(result), ["reading"]);
  assert.deepEqual(result.rows.map(({ key }) => key), ["reading"], "older firmware may leave things out");
});

test("what doesn't stop you from leaving is only a note", () => {
  const result = check({ stored: 14, sd: false, battery_ok: false });
  assert.deepEqual([result.ready, bad(result)], [true, []]);
  for (const key of ["stored", "card", "battery"]) assert.equal(row(result, key).state, "note", key);
  // A loose board without highlights still says something useful.
  assert.equal(check({}, payload(), { highlights: [] }).ready, true);
});

test("a height follows from what someone reads, for any highlight that asks for one", () => {
  const [one, ...rest] = adjustablesOf(device(), [AIR, LEVEL], payload().data);
  assert.deepEqual(rest, []);
  assert.deepEqual({ ...one }, { id: "Water level down:35 dist", label: "Water level", ask: "Height of the sensor", unit: "m", decimals: 2, key: "down:35", parameter: "dist", raw: 2800, scale: -0.001, own: null, offset: 0 });
  const offset = offsetFrom(one, 1.42);
  assert.equal(offset, 4.22);
  // Afterwards the app shows what the person read.
  assert.equal(readingsOf(device(own(offset)), [LEVEL], payload().data)[0].value.toFixed(2), "1.42");
  assert.equal(offsetFrom({ ...one, raw: null }, 1.42), undefined, "without a reading there is nothing to work out");
  assert.equal(offsetFrom({ ...one, raw: 1 / 3, scale: 1, decimals: 2 }, 1), 0.6667, "a little finer than what is shown");
  // Another product: a tank that is filled from below, in centimetres.
  const tank = highlight("Fuel", [{ profile: "p1", key: "cm", scale: 0.01, ask: "Height of the outlet" }]);
  const [fuel] = adjustablesOf(device([{ key: "*", nickname: null, overrides: { cm: { offset: 0.1, label: "Diesel" } } }]), [tank], { payload: { cm: 50 } });
  assert.deepEqual([fuel.key, fuel.label, fuel.own, offsetFrom(fuel, 0.7)], ["*", "Diesel", 0.1, 0.2]);
});

test("a visit has what the server takes, and no password", () => {
  const visit = startVisit(device(), "11111111-1111-4111-8111-111111111111", Date.UTC(2027, 0, 5, 3));
  noteCall(visit, { name: "setPublicationInterval", value: "5", answer: 1, about: { input: { kind: "number" } } });
  noteCall(visit, { name: "setWifi", value: "Office|secret", answer: 1, about: { input: { kind: "text", secret: true } } });
  noteCall(visit, { name: "mystery", value: "maybe secret", answer: null });
  const [one] = adjustablesOf(device(own(4.2)), [LEVEL], payload().data);
  noteOffset(visit, one, 1.42, 4.22);
  const checked = check({ online: true });
  const body = finishVisit(visit, { note: " New cable ", at: Date.UTC(2027, 0, 5, 3, 20), status: { ...GOOD, deep: { x: 1 } }, version: "0.1.2", checked });
  assert.deepEqual(body, {
    id: "11111111-1111-4111-8111-111111111111", device: "d1", startedAt: "2027-01-05T03:00:00.000Z", endedAt: "2027-01-05T03:20:00.000Z", note: "New cable",
    checks: { ready: true, version: "0.1.2", status: GOOD, readings: [{ label: "Water level", value: 1.4, unit: "m" }, { label: "Air temperature", value: 27.4, unit: "°C" }] },
    changes: [
      { kind: "call", name: "setPublicationInterval", value: "5", answer: "1" },
      { kind: "call", name: "setWifi", answer: "1" },
      { kind: "call", name: "mystery", answer: null },
      { kind: "offset", key: "down:35", parameter: "dist", label: "Water level", unit: "m", from: 4.2, to: 4.22, read: 1.42 },
    ],
  });
  assert.ok(!JSON.stringify(visit).includes("secret\""), "not on the phone either");
  // The link can end before anything was read.
  const empty = finishVisit(startVisit(device(), "2", 5), { note: "", at: 1, checked: undefined });
  assert.deepEqual([empty.note, empty.checks, empty.endedAt], [null, { ready: false, status: {}, readings: [] }, "1970-01-01T00:00:00.005Z"], "never before it started");
});

test("visits wait until they are taken, and none gets lost", async () => {
  const waiting = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }].map((body) => ({ body, name: "River" }));
  const send = (answers) => async ({ id }) => answers[id] ?? { status: 0 };
  let left = await sendVisits(waiting, send({}));
  assert.deepEqual([left.waiting.length, left.stopped], [4, "offline"], "no signal");
  left = await sendVisits(waiting, send({ a: { status: 200, data: { id: "a" } }, b: { status: 404, message: "This device was removed" }, c: { status: 401 } }));
  assert.deepEqual([left.sent, left.stopped, left.waiting.map(({ body }) => body.id)], [[{ id: "a" }], "signIn", ["b", "c", "d"]]);
  assert.equal(left.waiting[0].refused, "This device was removed", "someone decides what to do with it");
  let asked = 0;
  left = await sendVisits(left.waiting, async ({ id }) => (asked++, id === "c" ? { status: 500 } : { status: 200, data: { id } }));
  assert.deepEqual([asked, left.stopped, left.waiting.map(({ body }) => body.id)], [1, "server", ["b", "c", "d"]], "what was refused isn't sent again by itself");
  left = await sendVisits(left.waiting, async ({ id }) => ({ status: 200, data: { id } }), { again: true });
  assert.deepEqual([left.waiting, left.sent.length], [[], 3]);
});

test("the keys go after a while without contact, also when the clock is turned back", () => {
  const day = 24 * 3600e3, synced = Date.UTC(2027, 0, 1);
  assert.equal(isExpired({ syncedAt: synced, seen: synced }, synced + (KEEP_DAYS - 1) * day), false);
  assert.equal(isExpired({ syncedAt: synced, seen: synced }, synced + (KEEP_DAYS + 1) * day), true);
  const seen = seenAt({ syncedAt: synced, seen: synced + (KEEP_DAYS + 1) * day }, synced + day);
  assert.equal(isExpired({ syncedAt: synced, seen }, synced + day), true);
});

test("a visit is sent by who made it, to where it belongs", () => {
  const waiting = [["ana", "https://a.test"], ["ben", "https://a.test"], ["ana", "https://b.test"]].map(([person, address], i) => ({ body: { id: i }, name: "River", person, address }));
  const { mine, others } = ofPerson(waiting, { person: "ana", address: "https://a.test" });
  assert.deepEqual([mine.map(({ body }) => body.id), others.map(({ body }) => body.id)], [[0], [1, 2]]);
});

test("the bag has what is needed next to a device, and little else", () => {
  const latest = { ...device(own(4.2)), message: { topic: "t", receivedAt: "2027-01-05T03:00:00.000Z", content: { payload: { dist: 2800, t: 27.4 }, more: "x".repeat(5000) } } };
  latest.device = { ...latest.device, notes: "a long story", meta: { mainReading: "Air temperature air t", other: 1 }, lat: 1 };
  const one = carry(latest, [LEVEL, AIR]);
  assert.deepEqual([one.heardAt, one.main], ["2027-01-05T03:00:00.000Z", { label: "Air temperature", value: 27.4, unit: "°C", decimals: 1 }]);
  assert.ok(JSON.stringify(one).length < 700, JSON.stringify(one));
  assert.deepEqual(one.device.meta, { mainReading: "Air temperature air t" });
  assert.equal(carry({ ...latest, message: null }, [LEVEL]).main, undefined);
  assert.deepEqual([calledSo([one], "Hyphen 681a2b").length, calledSo([one], "Hyphen 1F22B0").length], [1, 0]);

  // Setting a height counts right away, and leaves the other settings alone.
  one.settings[0].overrides.dist.label = "Stage";
  const after = withOffset(one, { key: "down:35", parameter: "dist", to: 4.22 });
  assert.deepEqual(after.settings, [{ key: "down:35", nickname: null, overrides: { dist: { offset: 4.22, label: "Stage" } } }]);
  assert.equal(one.settings[0].overrides.dist.offset, 4.2, "the old one isn't changed");
  assert.deepEqual(withOffset({ ...one, settings: [] }, { key: "*", parameter: "cm", to: 1 }).settings, [{ key: "*", nickname: null, overrides: { cm: { offset: 1 } } }]);
  // Two visits that still wait: the last one counts, and only for its device.
  const waits = (device, to) => ({ device, changes: [{ kind: "call", name: "reboot", answer: "1" }, { kind: "offset", key: "down:35", parameter: "dist", to }] });
  const other = { ...one, device: { ...one.device, id: "d2" } };
  assert.deepEqual(withVisits([one, other], [waits("d1", 5), waits("d1", 6)]).map(({ settings }) => settings[0].overrides.dist.offset), [6, 4.2]);
});

test("the closest device comes first, with its newest nonce", () => {
  const heard = [["Hyphen a", 1, -80], ["Hyphen b", 2, -50], ["Hyphen a", 3, -78], ["Hyphen c", 4]].map(([name, nonce, strength]) => ({ id: name, name, nonce, strength }));
  assert.deepEqual(nearest(heard).map(({ name, nonce }) => [name, nonce]), [["Hyphen b", 2], ["Hyphen a", 3], ["Hyphen c", 4]]);
});

test("a sensor may be called battery or network, like the lines of the device itself", () => {
  const power = highlight("Charge", [{ sensor: "s-power", key: "bat" }]);
  const same = { ...device(), sensors: [{ key: "battery", sensor: "s-power" }, { key: "network", sensor: "s-power" }, { key: "network", sensor: "s-power" }] };
  const { rows } = check({ battery_ok: true, battery_pct: 90 }, { payload: { bat: 90 } }, { device: same, highlights: [power] });
  const keys = rows.map(({ key }) => key);
  assert.deepEqual(keys, [...new Set(keys)], "a list with the same key twice stops the page");
  assert.ok(rows.some(({ title }) => title.values?.name === "battery"));
});
