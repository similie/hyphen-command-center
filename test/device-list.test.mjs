// Which devices the Devices page shows, and in what order.
import assert from "node:assert/strict";
import { test } from "node:test";
import { listed, NO_SITE, withEvents } from "../src/lib/device-list.ts";

const at = (minutes) => new Date(Date.UTC(2026, 11, 28, 12, -minutes)).toISOString();
const row = (name, state, rest = {}) => ({
  device: {
    id: name,
    name,
    identity: `e00f${name.toLowerCase()}`,
    notes: rest.notes ?? null,
    site: rest.site ?? null,
    lastTouched: state === "new" ? null : at(rest.ago ?? 1),
  },
  state,
  problem: rest.problem ?? (state === "offline" || state === "attention"),
});
const rows = [
  row("Ubud", "online", { site: "bali", ago: 3 }),
  row("Ayung", "attention", { site: "bali", ago: 1, notes: "Below the weir" }),
  row("Cushing", "offline", { site: "oklahoma", ago: 300 }),
  row("Spare", "new"),
  row("Lost", "online", { site: "deleted", ago: 2 }),
];
const sites = ["bali", "oklahoma"];
const names = (ask = {}) =>
  listed(rows, { search: "", site: "", show: "", sort: "", ...ask }, sites).map(
    ({ device }) => device.name,
  );

test("without a choice every device is there, the last heard first and the new ones last", () => {
  assert.deepEqual(names(), ["Ayung", "Lost", "Ubud", "Cushing", "Spare"]);
});

test("a search looks in the name, the identity and the notes", () => {
  assert.deepEqual(names({ search: " ubu " }), ["Ubud"]);
  assert.deepEqual(names({ search: "E00FCUSH" }), ["Cushing"]);
  assert.deepEqual(names({ search: "weir" }), ["Ayung"]);
  assert.deepEqual(names({ search: "nothing like it" }), []);
});

test("a site shows its own devices, and a deleted site is no site", () => {
  assert.deepEqual(names({ site: "bali" }), ["Ayung", "Ubud"]);
  assert.deepEqual(names({ site: NO_SITE }), ["Lost", "Spare"]);
});

test("a device that sends with a problem is online and needs a look", () => {
  assert.deepEqual(names({ show: "online" }), ["Ayung", "Lost", "Ubud"]);
  assert.deepEqual(names({ show: "problems" }), ["Ayung", "Cushing"]);
  assert.deepEqual(names({ show: "offline" }), ["Cushing"]);
  assert.deepEqual(names({ show: "new" }), ["Spare"]);
});

test("an address with a choice that doesn't exist shows every device", () => {
  assert.equal(names({ show: "purple", sort: "size" }).length, 5);
});

test("choices work together, and by name", () => {
  assert.deepEqual(names({ site: "bali", show: "online", search: "u", sort: "name" }), ["Ayung", "Ubud"]);
  assert.deepEqual(names({ sort: "name" }), ["Ayung", "Cushing", "Lost", "Spare", "Ubud"]);
});

test("what a device sends moves into the list, and a heartbeat isn't a reading", () => {
  const before = [
    { device: rows[0].device, sensors: [], settings: [], message: null },
    { device: rows[2].device, sensors: [], settings: [], message: null },
  ];
  const heard = (topic, message) =>
    new Map([["Ubud", [{ topic, message, device: { ...rows[0].device, lastTouched: at(0) } }]]]);
  const beat = withEvents(before, heard("Hy/Post/Heartbeat", '{"pow":{"bat":80}}'));
  assert.equal(beat[0].device.lastTouched, at(0));
  assert.equal(beat[0].message, null);
  const sent = withEvents(before, heard("Hy/Post/Weather", '{"payload":{"t":21}}'));
  assert.deepEqual(sent[0].message.content, { payload: { t: 21 } });
  assert.equal(sent[1], before[1]);
});
