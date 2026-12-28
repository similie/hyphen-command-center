// Device problems: what people read, who gets an email and who may change what.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Queue } from "bullmq";
import { io } from "socket.io-client";
import { countOf, said, limitsFrom, limitsIn, needsLook, openFirst, tipsFor } from "../src/lib/problems.ts";
import { headline, statesAt, STEPS, tally } from "../src/lib/fleet-map/replay.ts";
import { ROLE, createUser, findUser, get, mailTo, patch, put, redis, setConfig, sql, stack, tokenFor } from "./support/app.mjs";

// The first page view starts the server. Before the first test, or it would clean up too early.
await get("/signin");

const NOW = Date.parse("2026-12-28T12:00:00Z");
const MINUTE = 60_000;
const ago = (minutes) => new Date(NOW - minutes * MINUTE).toISOString();
const problem = (values) => ({ id: randomUUID(), device: "A", kind: "battery", sensor: "", detail: {}, startedAt: ago(60), endedAt: null, takenBy: null, takenName: null, takenAt: null, ...values });
/** The words, with the values filled in. */
const words = (kind, detail, startedAt = ago(420)) => {
  const { text, values = {} } = said(problem({ kind, detail, startedAt }), NOW);
  return text.replace(/\{(\w+)\}/g, (_, name) => values[name]);
};

test("each problem says what was measured, in the unit it was measured in", () => {
  assert.equal(words("battery", { value: 24, below: 30, solar: 1.234 }), "24%, solar 1.2 V");
  assert.equal(words("battery", { value: 11.62, below: 11.8, unit: "V" }), "11.6 V");
  assert.equal(words("battery", { value: 11.62, below: 11.8, unit: "" }), "11.6");
  assert.equal(words("signal", { value: 7, below: 10 }), "7 of 31");
  assert.equal(words("signal", { value: -110, below: -100, unit: "dBm" }), "-110 dBm");
  assert.equal(words("offline", { battery: 11 }), "Last heard 7 hours ago, battery 11%");
  assert.equal(words("offline", { battery: 11.5, batteryUnit: "V" }), "Last heard 7 hours ago, battery 11.5 V");
  assert.equal(words("offline", {}), "Last heard 7 hours ago");
  assert.equal(words("no_reading", { name: "Ultrasonic", readings: ["Level", "Distance"] }), "Ultrasonic: Level, Distance");
  assert.equal(words("no_reading", { readings: ["Air"] }), "Air");
  assert.equal(words("rolled_back", { build: "b-2", running: "1.0.9" }), "Build b-2 failed, it runs 1.0.9");
  assert.equal(words("rolled_back", { build: "b-2" }), "Build b-2 failed");
  assert.equal(words("rolled_back", {}), "It went back to its previous firmware");
});

test("a step that needs a function is only there when the device has it", () => {
  const has = (list, name) => list.some((tip) => tip.includes(name));
  assert.ok(!has(tipsFor("battery"), "low power"));
  assert.ok(!has(tipsFor("battery", ["reboot"]), "low power"));
  assert.ok(has(tipsFor("battery", ["setLowPowerMode"]), "low power"));
  for (const kind of ["offline", "battery", "no_reading", "signal", "rolled_back"]) assert.ok(tipsFor(kind).length > 1, kind);
  assert.ok(!JSON.stringify(tipsFor("offline")).includes("Bluetooth"), "not before the phone page is there");
});

test("silent devices first, then the newest", () => {
  const list = [problem({ id: "old", startedAt: ago(90) }), problem({ id: "new", startedAt: ago(5) }), problem({ id: "off", kind: "offline", startedAt: ago(300) })];
  assert.deepEqual(openFirst(list).map(({ id }) => id), ["off", "new", "old"]);
  assert.equal(countOf([...list, problem({ endedAt: ago(1) })]), 3);
});

test("a profile keeps only what differs from the normal limits", () => {
  const normal = limitsIn(undefined);
  assert.deepEqual(limitsFrom(normal), {});
  assert.deepEqual([normal.battery.below, normal.battery.until, normal.no_reading.times, normal.signal.below, normal.signal.minutes], [30, 35, 3, 10, 60]);
  for (const limits of [
    { battery: { on: false } },
    { battery: { below: 20, until: 35 } },
    { battery: { below: 11.8, until: 12.2, key: "volts", unit: "V" }, signal: { minutes: 30 } },
    { no_reading: { times: 5 }, rolled_back: { on: false }, offline: { on: false } },
  ]) assert.deepEqual(limitsFrom(limitsIn(limits)), limits, JSON.stringify(limits));
  // The API lets one end at the limit itself when nobody said where it ends.
  assert.equal(limitsIn({ battery: { below: 40 } }).battery.until, 40);
  const cleared = limitsIn({ battery: { key: "volts", unit: "V" } });
  cleared.battery.key = " ";
  assert.deepEqual(limitsFrom(cleared), {}, "a unit belongs to a parameter");
});

test("a device that works but has a problem needs a look, also in the replay", () => {
  const list = [problem({ startedAt: ago(300), endedAt: ago(60) }), problem({ device: "B", kind: "offline" }), problem({ device: "C" })];
  const at = (minutes) => [...needsLook(list, NOW - minutes * MINUTE)].sort();
  assert.deepEqual([at(301), at(300), at(100), at(60), at(30)], [[], ["A"], ["A"], ["C"], ["C"]]);
  assert.deepEqual([...needsLook(list)], ["C"], "now");

  const moments = Array.from({ length: STEPS + 1 }, (_, i) => NOW - (STEPS - i) * 30 * MINUTE);
  const devices = ["A", "B", "C"].map((id) => ({ id, name: id, lastTouched: new Date(id === "B" ? NOW - 60 * MINUTE : NOW).toISOString() }));
  const heard = { moments, devices: { A: moments.map(() => 10), B: moments.map((_, i) => (i > 46 ? 3000 : 10)), C: moments.map(() => 10) } };
  const needs = (moment) => needsLook(list, moment);
  const states = (step) => Object.fromEntries(statesAt(devices, heard, step, () => 15, NOW, needs));
  assert.deepEqual(states(STEPS), { A: "online", B: "offline", C: "attention" });
  assert.deepEqual(states(STEPS - 4), { A: "attention", B: "online", C: "online" });
  const bars = tally(devices, heard, () => 15, NOW, needs);
  assert.deepEqual(bars.at(-1), { online: 1, attention: 1, offline: 1 });
  assert.deepEqual(bars[0], { online: 3, attention: 0, offline: 0 });
});

test("the headline counts the devices that need a look", () => {
  const say = (silent, troubled, total = 6) => {
    const devices = Array.from({ length: total }, (_, i) => ({ id: "ABCDEFGHIJ"[i], name: "ABCDEFGHIJ"[i], site: "s" + i }));
    const { title, names, troubled: worried } = headline({ devices, sites: [], minutes: () => 15, at: NOW, heard: ({ id }) => NOW - (silent.includes(id) ? 90 : 1) * MINUTE, needs: new Set(troubled) });
    return [title.text, title.values, names, worried];
  };
  assert.deepEqual(say([], []), ["All devices are fine", undefined, [], []]);
  assert.deepEqual(say([], ["C"]), ["{name} needs a look", { name: "C" }, [], ["C"]]);
  assert.deepEqual(say(["A"], []), ["{name} is offline", { name: "A" }, ["A"], []]);
  assert.deepEqual(say(["A"], ["A"]), ["{name} is offline", { name: "A" }, ["A"], []], "silent says it all");
  assert.deepEqual(say(["A"], ["B", "C"]), ["{count, plural, one {# device needs} other {# devices need}} a look", { count: 3 }, ["A"], ["B", "C"]]);
});

// ---------- the server
const queue = new Queue("device-problems", { connection: { url: stack.redis } });
const sockets = [];
after(async () => {
  sockets.forEach((socket) => socket.disconnect());
  await queue.close();
});
const place = { id: randomUUID(), name: "River", timezone: "Asia/Dili" };
const at = (values) => ({ id: randomUUID(), kind: "offline", sensor: "", detail: {}, startedAt: "2026-12-28T01:14:00.000Z", device: { id: randomUUID(), name: "Station" }, site: place, ...values });
const email = (problems, rest = {}) => queue.add("email", { at: Date.now(), problems, together: null, ...rest });
const people = async () => {
  const roles = { visitor: ROLE.VISITOR, manager: ROLE.MANAGER, leader: ROLE.USER_MANAGER, admin: ROLE.ADMIN };
  const all = {};
  for (const [name, role] of Object.entries(roles)) all[name] = await createUser({ role });
  all.quiet = await createUser({ role: ROLE.MANAGER, opt_out: true });
  all.gone = await createUser({ role: ROLE.MANAGER, active: false });
  all.invited = await createUser({ role: ROLE.MANAGER, reset_password: true });
  return all;
};
/** So that a test only reaches its own people. */
const alone = () => sql`update "user" set active = false`;
const inbox = (person, options) => mailTo(person.email, options);

test("four devices that fail together are one email, for everyone who looks after devices", async () => {
  await alone();
  const { manager, leader, admin, visitor, quiet, gone, invited } = await people();
  const names = ["North", "South", "East", "West <b>"];
  await email([...names.map((name) => at({ device: { id: randomUUID(), name } })), at({ kind: "battery", detail: { value: 24, below: 30 }, site: null, device: { id: randomUUID(), name: "Alone" } })]);
  // A second one would be there by then.
  const got = await Promise.all([manager, leader, admin].map((person) => inbox(person, { count: 2, wait: 1500 })));
  for (const mails of got) {
    assert.equal(mails.length, 1);
    const [{ subject, body }] = mails;
    assert.equal(subject, "5 devices need a look");
    const [plain, html] = body.split("<!DOCTYPE");
    for (const text of [plain, html]) for (const word of ["River", "North", "South", "East", "West", "Alone", "Without a site", "Battery low", "24%", "10:14", "GMT+9", "/events"]) assert.ok(text.includes(word), `${word} in ${text.slice(0, 1500)}`);
    assert.ok(!html.includes("West <b>"), "names are text");
    assert.match(plain, /probably the network or the power there/);
    assert.doesNotMatch(body, /https?:\/\/(?!localhost:5173)[\w.]+/);
  }
  for (const person of [visitor, quiet, gone, invited]) assert.deepEqual(await inbox(person, { wait: 50 }), [], JSON.stringify([person.role, person.opt_out, person.active]));
});

test("one problem says what it is, and the first thing to try", async () => {
  await alone();
  const person = await createUser({ role: ROLE.MANAGER });
  const one = at({ kind: "battery", detail: { value: 24, below: 30, solar: 1.2 }, device: { id: randomUUID(), name: "Viqueque" } });
  await email([one]);
  const [{ subject, body }] = await inbox(person);
  assert.equal(subject, "Viqueque: battery low");
  for (const word of ["24%, solar 1.2 V", "River", `/events?problem=${one.id}`, "solar panel"]) assert.ok(body.includes(word), word);
});

test("several at one place say which place", async () => {
  await alone();
  const person = await createUser({ role: ROLE.MANAGER });
  await email([at({ device: { id: "1", name: "A" } }), at({ device: { id: "2", name: "B" } }), at({ kind: "battery", detail: { value: 9 }, device: { id: "2", name: "B" } })]);
  const [{ subject, body }] = await inbox(person);
  assert.equal(subject, "River: 2 devices need a look");
  assert.doesNotMatch(body, /probably the network/, "two can be chance");
  await email(["01:14", "03:00", "05:20"].map((time, i) => at({ startedAt: `2026-12-28T${time}:00.000Z`, device: { id: String(i), name: "D" + i } })));
  const [, later] = await inbox(person, { count: 2 });
  assert.doesNotMatch(later.body, /same time/, "they stopped one after the other");
});

test("a silent fleet is about the broker, not about each device", async () => {
  await alone();
  const person = await createUser({ role: ROLE.MANAGER });
  const many = Array.from({ length: 300 }, (_, i) => at({ device: { id: randomUUID(), name: `Device ${i}` } }));
  await email(many, { together: { since: "2026-12-28T01:14:00.000Z", connected: true } });
  const [{ subject, body }] = await inbox(person);
  assert.equal(subject, "No device is reporting");
  assert.match(body, /message broker/);
  assert.match(body, /300 devices/);
  assert.ok(body.length < 15_000, "not a list of all of them");
  await email(many.slice(0, 40));
  const [, list] = await inbox(person, { count: 2 });
  assert.equal(list.subject, "River: 40 devices are offline");
  assert.match(list.body, /and 20 more/);
});

test("an email that waited too long isn't sent any more", async () => {
  await alone();
  const person = await createUser({ role: ROLE.MANAGER });
  await email([at({})], { at: Date.now() - 7 * 60 * MINUTE });
  assert.deepEqual(await inbox(person, { wait: 800 }), []);
});

test("a switch for each problem, for everyone who manages users", async () => {
  await alone();
  const { manager, leader, admin, visitor } = await people();
  const change = (as, body) => put("/api/v1/config/problem-emails", body, { as });
  for (const as of [undefined, visitor, manager]) assert.equal((await change(as, { offline: false })).status, 401);
  for (const wrong of [null, [], {}, { waiting: true }, { offline: "no" }, { offline: 1 }]) assert.equal((await change(leader, wrong)).status, 400, JSON.stringify(wrong));
  const saved = await change(leader, { offline: false });
  assert.deepEqual([saved.status, saved.json], [200, { offline: false, battery: true, no_reading: true, signal: false, rolled_back: true }]);
  assert.deepEqual((await change(admin, { signal: true })).json, { offline: false, battery: true, no_reading: true, signal: true, rolled_back: true });
  assert.deepEqual(JSON.parse(await redis.get("problem-emails")), { offline: false, battery: true, no_reading: true, signal: true, rolled_back: true }, "the API reads it there");

  await email([at({ device: { id: "1", name: "Silent" } }), at({ kind: "signal", detail: { value: 7 }, device: { id: "2", name: "Weak" } })]);
  const [{ subject, body }] = await inbox(manager);
  assert.equal(subject, "Weak: weak signal");
  assert.doesNotMatch(body, /Silent/);
  await email([at({})]);
  assert.equal((await inbox(manager, { count: 2, wait: 800 })).length, 1);
  await setConfig({ problem_emails: {} });
});

test("someone can choose to hear only about signing in", async () => {
  const user = await createUser({ role: ROLE.MANAGER });
  const saved = await patch(`/api/v1/users/${user.uid}/profile`, { optOut: true }, { as: user });
  assert.equal(saved.status, 200, saved.text.slice(0, 200));
  assert.equal((await findUser(user.uid)).opt_out, true);
});

test("everyone who may see devices sees their problems, and only some the raw messages", async () => {
  const { visitor, manager, leader } = await people();
  const guest = await createUser({ role: ROLE.GUEST });
  const open = async (path, as) => (await get(path, { as })).status;
  assert.deepEqual([await open("/events", visitor), await open("/events", manager), await open("/events", leader)], [200, 200, 200]);
  assert.deepEqual([await open("/admin/events", visitor), await open("/admin/events", manager), await open("/admin/events", leader)], [303, 303, 200]);
  assert.equal(await open("/events", guest), 303);
  assert.equal(await open("/events", undefined), 303);
});

test("open pages hear about every change", async () => {
  const listen = async (role) => {
    const socket = io(stack.app, { transports: ["websocket"], forceNew: true, extraHeaders: { cookie: `e_ses_val=${encodeURIComponent(tokenFor(await createUser({ role })))}` } });
    sockets.push(socket);
    const got = [];
    socket.on("problems", (data) => got.push(data));
    await new Promise((resolve) => socket.on("connect", resolve));
    return got;
  };
  const got = await listen(ROLE.VISITOR);
  const one = { id: randomUUID(), device: randomUUID(), kind: "battery", startedAt: new Date().toISOString() };
  await queue.add("changed", one);
  for (let i = 0; i < 100 && !got.length; i++) await new Promise((r) => setTimeout(r, 30));
  assert.equal(got[0]?.id, one.id);
});
