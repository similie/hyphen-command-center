// What the pages of a device say about commands, sensors and forwarders.
import assert from "node:assert/strict";
import { test } from "node:test";
import { describe, inWords, isNewer, stageOf } from "../src/lib/commands.ts";
import { asksFor, forDevice, patternOf, scopeOf, targetsFor } from "../src/lib/forwarders.ts";
import { contentOf, kindOf, shortTopic, uptime, versionOf } from "../src/lib/messages.ts";
import { roomFor } from "../src/lib/sensors.ts";
import { offsetIn, zoneOf } from "../src/lib/time-zones.ts";

const NOW = Date.parse("2026-12-28T10:00:00Z");
const at = (seconds) => new Date(NOW + seconds * 1000).toISOString();
const stage = (state, sentCount, meta = {}) => stageOf({ state, sentCount, meta }, NOW);

test("a command is only done when the device says so", () => {
  assert.equal(stage(0, 0), "waiting");
  assert.equal(stage(0, 1, { answerBy: at(30) }), "sent");
  assert.equal(stage(0, 1, { answerBy: at(-1) }), "silent", "the page doesn't wait for the server to say it");
  assert.equal(stage(3, 1), "silent");
  assert.equal(stage(1, 1, { described: true }), "confirmed");
  assert.equal(stage(-1, 1, { described: true }), "refused");
  // Nobody said what its answers mean, so it isn't called done.
  assert.equal(stage(1, 1, {}), "answered");
  assert.equal(stage(1, 1, { described: false }), "answered");
});

test("something that is safe to repeat goes out again for a day", () => {
  const meta = { repeat: true, answerBy: at(-1) };
  assert.equal(stage(0, 1, { ...meta, until: at(3600) }), "repeating");
  assert.equal(stage(0, 4, { ...meta, until: at(-1) }), "silent");
  assert.equal(stage(0, 2, { repeat: true, answerBy: at(10), until: at(3600) }), "sent");
});

test("one that never left is not the same as one without an answer", () => {
  assert.equal(stage(3, 0), "unsent");
  assert.equal(stage(0, 0, { until: at(-1) }), "unsent");
  assert.equal(stage(2, 0), "canceled");
  assert.equal(stage(2, 1), "stopped", "it may have worked");
});

test("the closest description counts, as in the API", () => {
  const make = (name, rest = {}) => ({ type: "Function", name, profile: null, ...rest });
  const all = [make("set*"), make("setLevel*"), make("setLevel1"), make("set*", { profile: "p" }), make("setLevel1", { type: "Variable" })];
  assert.equal(describe(all, "Function", "setLevel1"), all[2]);
  assert.equal(describe(all, "Function", "setLevel2"), all[1]);
  assert.equal(describe(all, "Function", "setLevel1", "p"), all[3], "for this profile first");
  assert.equal(describe(all, "Function", "setLevel1", "q"), all[2]);
  assert.equal(describe(all, "Function", "reboot"), undefined);
});

test("a value reads as somebody described it", () => {
  assert.equal(inWords({ kind: "choice", choices: [{ value: "0", label: "Analog" }] }, "0"), "Analog");
  assert.equal(inWords({ kind: "choice", choices: [{ value: "0", label: "Analog" }] }, "7"), "7");
  assert.equal(inWords({ kind: "number", unit: "minutes" }, "15"), "15 minutes");
  assert.equal(inWords(undefined, "-1"), "-1");
  assert.equal(inWords({ kind: "text", secret: true }, "x"), "");
});

const sensor = (name, pins = [], max = 0, sensorType = "digital") => ({ id: name, name, identity: name, pins, max, sensorType });
const on = (one, key) => ({ ...one, key });

test("a sensor that doesn't fit says why, and a free pin is offered", () => {
  const level = sensor("level", ["33", "35"], 2);
  assert.deepEqual(roomFor(level, []), { pins: ["33", "35"] });
  assert.deepEqual(roomFor(level, [on(level, "level:33")]), { pins: ["35"] });
  assert.equal(roomFor(level, [on(level, "level:33"), on(level, "level:35")]).full, "same");
  const rain = sensor("rain", ["33"]);
  assert.equal(roomFor(rain, [on(level, "level:33")]).full, "pins");
  assert.equal(roomFor(sensor("air"), [on(sensor("air"), "air")]).full, "here", "without a pin there can be one");
  assert.equal(roomFor(level, [on(rain, "rain:12")], 1).full, "device");
  assert.deepEqual(roomFor(sensor("many"), []), { pins: [] }, "0 is no limit");
});

test("sensors on one SDI-12 wire share its pin", () => {
  const soil = sensor("soil", ["13"], 0, "sdi-12");
  const weather = sensor("weather", ["13"], 1, "sdi-12");
  assert.deepEqual(roomFor(soil, [on(weather, "weather:0:13"), on(soil, "soil:1:13")]), { pins: ["13"] });
  assert.equal(roomFor(sensor("rain", ["13"]), [on(soil, "soil:0:13")]).full, "pins");
});

test("a device gets the forwarders of its site, its sensors and the fleet", () => {
  const make = (name, ownedBy, owner) => ({ id: name, name, ownedBy, owner });
  const all = [make("own", "device", "d"), make("other", "device", "x"), make("fleet", "system", "s"), make("old", "system", null), make("here", "site", "bali"), make("there", "site", "java"), make("rain", "sensor", "rain"), make("level", "sensor", "level")];
  const found = forDevice(all, { id: "d", site: "bali" }, ["rain", "rain"]);
  assert.deepEqual(found.own.map((f) => f.name), ["own"]);
  assert.deepEqual(found.others.map((f) => f.name), ["fleet", "here", "rain"]);
  const names = { site: [{ id: "bali", name: "Bali" }], sensor: [{ id: "rain", name: "Rain gauge" }], device: [] };
  assert.deepEqual(scopeOf(all[4], names), { on: "site", name: "Bali" });
  assert.deepEqual(scopeOf(all[2], names), { on: "system" });
  assert.deepEqual(scopeOf(all[3], names), { on: "nowhere" }, "the API doesn't run one without an owner");
  assert.deepEqual(scopeOf(all[1], names), { on: "device", name: undefined }, "the device was removed");
});

test("a pattern is suggested from what a device really sent", () => {
  assert.equal(patternOf("Hy/Post/Air/0E43B8", "0E43B8"), "Hy/Post/Air/+");
  assert.equal(patternOf("farm/0E43B8/up", "0E43B8"), "farm/+/up");
});

test("a late reply to sending doesn't undo the answer", () => {
  const known = (state, sentCount) => ({ state, sentCount });
  assert.equal(isNewer(known(1, 1), known(0, 1)), false);
  assert.equal(isNewer(known(0, 2), known(0, 1)), false);
  assert.equal(isNewer(known(0, 0), known(0, 1)), true);
  assert.equal(isNewer(known(3, 1), known(1, 1)), true, "late is still an answer");
});

test("only readings change what is shown, whatever they are called", () => {
  for (const topic of ["Hy/Post/Air/1", "Hy/Post/Maintain/1", "farm/1/up"]) assert.equal(kindOf(topic), "reading", topic);
  for (const topic of ["Hy/Post/Function/1/reboot/2", "Hy/Post/Variable/Result/1", "Hy/Config/1/Time", "Hy/Get/Devices/1"]) assert.equal(kindOf(topic), "other", topic);
  assert.deepEqual([kindOf("Hy/Post/Heartbeat/1"), kindOf("Hy/Post/Register/1")], ["heartbeat", "register"]);
  assert.deepEqual(contentOf("Hy/Post/Maintain/1", '{"a":1}'), { content: { a: 1 }, maintenance: true });
  assert.deepEqual(contentOf("x", "20.5 C"), { content: null, maintenance: false });
  assert.deepEqual(contentOf("x", "20.5"), { content: null, maintenance: false });
});

test("times are those of the place, or of the clock of the device", () => {
  assert.equal(zoneOf("Asia/Makassar", 3), "Asia/Makassar");
  assert.equal(offsetIn(zoneOf(undefined, 8), NOW), "GMT+8");
  assert.equal(offsetIn(zoneOf(undefined, -5), NOW), "GMT-5");
  assert.equal(zoneOf(undefined, 0), "UTC");
  assert.equal(offsetIn(zoneOf(undefined, 5.75), NOW), "GMT+5:45");
  assert.equal(offsetIn(zoneOf(undefined, -3.5), NOW), "GMT-3:30");
  assert.ok(zoneOf(undefined, null), "the browser's own");
  assert.deepEqual([uptime("1203:14:05", "en"), uptime("05:14:05", "en"), uptime("00:02:05", "en"), uptime("3d", "en")], ["50 days", "5 hours", "2 minutes", "3d"]);
});

test("a forwarder asks for every value of its template, and keeps their ids in place", () => {
  const template = { targets: [
    { kind: "http", method: "PUT", urlTemplate: "https://a", headers: [{ key: "token", derived: true }, { key: "Accept", derived: false, value: "text/plain" }], bodyTemplate: [{ key: "station", derived: true }] },
    { kind: "mqtt", topicTemplate: "levels/{device.identity}", payloadTemplate: [{ key: "station", derived: true }] },
  ] };
  const asked = asksFor(template);
  assert.deepEqual(asked.map(({ place, key, fixed }) => [place, key, fixed]), [
    ["0.headers.token", "token", undefined],
    ["0.headers.Accept", "Accept", "text/plain"],
    ["0.bodyTemplate.station", "station", undefined],
    ["1.payloadTemplate.station", "station", undefined],
  ]);
  const ids = Object.fromEntries(asked.map(({ place }, i) => [place, `id-${i}`]));
  assert.deepEqual(targetsFor(template, ids), [
    { kind: "http", method: "PUT", urlTemplate: "https://a", headers: ["id-0", "id-1"], bodyTemplate: ["id-2"] },
    { kind: "mqtt", topicTemplate: "levels/{device.identity}", payloadTemplate: ["id-3"] },
  ]);
});

test("templates from before are read as they were meant", () => {
  const old = { targets: [
    { type: "http", name: "Ingest", method: "POST", urlTemplate: "https://a", headers: [{ key: "secret", derived: true }] },
    { kind: "mqtt", topicTemplate: "a", payloadTemplate: [], bodyTemplate: [{ key: "station", derived: true }] },
  ] };
  assert.deepEqual(asksFor(old).map(({ place }) => place), ["0.headers.secret", "1.payloadTemplate.station"]);
  assert.deepEqual(targetsFor(old, {}).map(({ kind }) => kind), ["http", "mqtt"]);
  assert.deepEqual(asksFor(undefined), []);
});

test("a device's own messages are listed without its identity", () => {
  assert.equal(shortTopic("Hy/Post/Heartbeat/e00f", "e00f"), "Hy/Post/Heartbeat");
  assert.equal(shortTopic("Hy/e00f/Reading", "e00f"), "Hy/Reading");
  assert.equal(shortTopic("e00f", "e00f"), "e00f");
  assert.equal(shortTopic("levels/e00f-2", "e00f"), "levels/e00f-2");
});

test("a sensor without a list of pins fits like one with an empty list", () => {
  assert.deepEqual(roomFor({ id: "a", max: 0, sensorType: "analog", pins: null }, []), { pins: [] });
});

test("the version is the one that a device said last", () => {
  const registered = (createdAt, version) => ({ createdAt, meta: version ? { version } : {} });
  const beat = { createdAt: "2026-12-30T11:00:52Z", sys: { v: "0.1.7" } };
  assert.equal(versionOf(registered("2026-12-30T11:15:30Z", "0.1.8"), beat), "0.1.8", "right after an update");
  assert.equal(versionOf(registered("2026-12-30T10:20:59Z", "0.1.6"), beat), "0.1.7");
  assert.equal(versionOf(registered("2026-12-30T11:15:30Z"), beat), "0.1.7", "a device that doesn't tell it when it registers");
  assert.equal(versionOf(undefined, beat), "0.1.7", "only managers see the registration");
  assert.equal(versionOf(registered("2026-12-30T10:20:59Z", "0.1.8"), { ...beat, sys: null }), "0.1.8");
  assert.equal(versionOf(undefined, undefined), undefined);
});
