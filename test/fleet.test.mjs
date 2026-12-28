// What the Fleet page says about a day, and where the map goes.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  STEPS,
  headline,
  stateAt,
  statesAt,
  tally,
} from "../src/lib/fleet-map/replay.ts";
import { around, gathered, spreadOf } from "../src/lib/fleet-map/view.ts";
import { estimate, rangeOf, shade } from "../src/lib/fleet-map/estimate.ts";
import { bordersOf, landOf } from "../src/lib/fleet-map/outline.ts";
import { onMap, readingsBefore } from "../src/lib/highlights.ts";
import { readFileSync } from "node:fs";

const NOW = Date.parse("2026-12-28T12:00:00Z");
const HOUR = 3600_000;
const moments = Array.from(
  { length: STEPS + 1 },
  (_, i) => NOW - ((STEPS - i) * HOUR) / 2,
);
const NAMES = "ABCDEFGHIJ";
/** A fleet where each device was heard this many hours ago; null is never. */
const fleet = (hours, site = () => "bali") =>
  hours.map((h, i) => ({
    id: NAMES[i],
    name: NAMES[i],
    site: site(i),
    lastTouched: h === null ? null : new Date(NOW - h * HOUR).toISOString(),
  }));
const say = (hours, rest = {}) =>
  headline({
    devices: fleet(hours, rest.site),
    sites: [
      { id: "bali", name: "Bali" },
      { id: "paris", name: "Paris" },
    ],
    minutes: () => 15,
    at: NOW,
    heard: ({ lastTouched }) => (lastTouched ? +new Date(lastTouched) : null),
    ...rest.also,
  });

test("a device is online as long as its own kind may be quiet", () => {
  assert.equal(stateAt(NOW - 14 * 60_000, NOW, 15), "online");
  assert.equal(stateAt(NOW - 15 * 60_000, NOW, 15), "offline");
  assert.equal(stateAt(NOW - 15 * 60_000, NOW, 60), "online");
  assert.equal(stateAt(null, NOW, 15), "new");
});

test("the replay shows who was online then, not who is now", () => {
  const [device] = fleet([0]);
  const heard = {
    moments,
    devices: {
      A: moments.map((_, i) =>
        i < 10 ? null : i < 20 ? 60 : i === STEPS ? 5 : 7200,
      ),
    },
  };
  const at = (step) => statesAt([device], heard, step, () => 15, NOW).get("A");
  assert.deepEqual([0, 9, 10, 19, 20, 47, 48].map(at), [
    "new",
    "new",
    "online",
    "online",
    "offline",
    "offline",
    "online",
  ]);
  // Heard before the messages that are kept: it was there, and quiet.
  const old = {
    id: "O",
    lastTouched: new Date(NOW - 90 * 24 * HOUR).toISOString(),
  };
  assert.equal(
    statesAt(
      [old],
      { moments, devices: { O: moments.map(() => null) } },
      5,
      () => 15,
      NOW,
    ).get("O"),
    "offline",
  );
  // Added after the replay was read, and the last message of now counts.
  const fresh = { id: "F", lastTouched: new Date(NOW).toISOString() };
  assert.equal(
    statesAt([fresh], heard, STEPS, () => 15, NOW).get("F"),
    "online",
  );
  assert.equal(statesAt([fresh], heard, 4, () => 15, NOW).get("F"), "new");
});

test("a bar for every half hour, without the devices that never connected", () => {
  const devices = fleet([0, 5, null]);
  const heard = {
    moments,
    devices: {
      A: moments.map(() => 10),
      B: moments.map((_, i) => (i <= 38 ? 10 : (i - 38) * 1800)),
      C: moments.map(() => null),
    },
  };
  const bars = tally(devices, heard, () => 15, NOW);
  assert.equal(bars.length, STEPS);
  assert.deepEqual(bars[0], { online: 2, attention: 0, offline: 0 });
  assert.deepEqual(bars.at(-1), { online: 1, attention: 0, offline: 1 });
  assert.equal(bars.filter(({ offline }) => offline).length, 10);
});

test("the headline is about devices", () => {
  assert.match(say([0, 0, 0]).title.text, /All devices are fine/);
  assert.deepEqual(say([0, 0, 3]).title, {
    text: "{name} is offline",
    values: { name: "C" },
  });
  assert.equal(say([0, 0, 3]).since, NOW - 3 * HOUR);
  const two = say([0, 0, 3, 9, 0, 0, 0], {
    site: (i) => (i % 2 ? "paris" : "bali"),
  });
  assert.equal(two.title.values.count, 2);
  assert.deepEqual(two.names, ["C", "D"]);
  assert.match(say([null, null]).title.text, /Nothing is reporting yet/);
  assert.match(say([]).title.text, /No devices/);
  assert.match(say([5, 9]).title.text, /No device is online/);
});

test("half of a site that stops at the same moment is one problem, not many", () => {
  const site = (i) => (i < 5 ? "bali" : "paris");
  const together = say([4, 4.01, 4.1, 0, 0, 0, 0, 0], { site });
  assert.deepEqual(together.title.values, {
    offline: 3,
    total: 5,
    site: "Bali",
  });
  assert.equal(together.together, true);
  // They stopped one by one, so nothing is said about the reason.
  assert.equal(say([4, 9, 20, 0, 0, 0, 0, 0], { site }).together, false);
  // Two of them can be chance.
  assert.equal(
    say([4, 4, 0, null], { site: () => "bali" }).title.values.count,
    2,
  );
});

test("the map finds the shortest way around its devices", () => {
  const box = (...lngs) =>
    around(lngs.map((lng) => ({ lat: 0, lng }))).map((n) => Math.round(n));
  assert.deepEqual(box(115, 126), [115, 0, 126, 0]);
  assert.deepEqual(box(178, -179), [178, 0, 181, 0], "across the 180° line");
  assert.deepEqual(box(-179, 178, 177), [177, 0, 181, 0]);
  assert.deepEqual(
    box(-97, 2, 115, 126),
    [-97, 0, 126, 0],
    "several continents",
  );
  assert.deepEqual(
    box(0),
    [0, 0, 0, 0],
    "a device on the line through Greenwich",
  );
  assert.deepEqual(box(180, -180), [180, 0, 180, 0]);
  assert.equal(around([]), undefined);
  assert.equal(around([{ lat: null, lng: 4 }]), undefined);
});

test("a site is one mark until its devices can be told apart", () => {
  const close = [
    { lat: -8.6, lng: 115.2 },
    { lat: -8.7, lng: 115.3 },
  ];
  assert.equal(gathered(close, 2), true);
  assert.equal(gathered(close, 11), false);
  const wide = [
    { lat: 0, lng: 178 },
    { lat: 0, lng: -178 },
  ];
  assert.equal(gathered(wide, 3), true);
  assert.equal(gathered(wide, 6), false, "four degrees apart, not 356");
  assert.equal(gathered([close[0]], 4), true);
  assert.equal(gathered([close[0]], 10), false);
});

test("how far a value reaches depends on how far apart the devices are", () => {
  const far = spreadOf([
    { lat: 0, lng: 10 },
    { lat: 1, lng: 11 },
  ]);
  const near = spreadOf([
    { lat: 0, lng: 10 },
    { lat: 0.01, lng: 10.01 },
  ]);
  assert.ok(far > near && near > 0);
  assert.equal(
    spreadOf([
      { lat: 0, lng: 179.5 },
      { lat: 0, lng: -179.5 },
    ]).toFixed(4),
    spreadOf([
      { lat: 0, lng: 9.5 },
      { lat: 0, lng: 10.5 },
    ]).toFixed(4),
  );
});

test("the colours of a layer run from the lowest to the highest value", () => {
  assert.deepEqual(rangeOf([12, 31, 20], "line"), [12, 31]);
  assert.deepEqual(rangeOf([2, 8], "bar"), [0, 8], "rain starts at nothing");
  assert.deepEqual(rangeOf([-3, -1], "bar"), [-3, 0]);
  assert.equal(rangeOf([], "line"), undefined);
  const ramp = [
    [0, 0, 0],
    [100, 0, 0],
    [200, 0, 100],
  ];
  assert.deepEqual(
    [0, 0.5, 0.75, 1, 2, -1].map((part) => shade(ramp, part)),
    [
      [0, 0, 0],
      [100, 0, 0],
      [150, 0, 50],
      [200, 0, 100],
      [200, 0, 100],
      [0, 0, 0],
    ],
  );
});

test("an estimate is only drawn around devices that measured something", () => {
  const ramp = [
    [0, 0, 0],
    [255, 0, 0],
  ];
  const box = [170, -10, 190, 10];
  const one = (lng, value, lat = 0) => ({ lng, lat, value, reach: 1 });
  const size = { width: 80, height: 80 };
  const at = (pixels, x, y) => [
    ...pixels.slice((y * 80 + x) * 4, (y * 80 + x) * 4 + 4),
  ];
  const drawn = estimate(
    [one(-175, 10), one(175, 0)],
    box,
    size,
    [0, 10],
    ramp,
  );
  assert.ok(at(drawn, 60, 40)[0] > 240, "the high one, across the 180° line");
  assert.ok(at(drawn, 60, 40)[3] > 100);
  assert.ok(at(drawn, 20, 40)[0] < 15);
  assert.ok(at(drawn, 20, 40)[3] > 100);
  assert.equal(at(drawn, 40, 2)[3], 0, "clear where there are no devices");
  const mixed = estimate(
    [one(179.5, 0), one(-179.5, 10)],
    box,
    size,
    [0, 10],
    ramp,
  );
  assert.ok(Math.abs(at(mixed, 40, 40)[0] - 128) < 20, "between the two");
  assert.ok(estimate([], box, size, [0, 10], ramp).every((v) => v === 0));
  assert.ok(
    at(estimate([one(180, 4)], box, size, [4, 4], ramp), 40, 40)[3] > 100,
    "when all are the same",
  );
});

test("an estimate goes on around the whole world", () => {
  const drawn = estimate(
    [{ lat: 0, lng: 178, value: 5, reach: 6 }],
    [-180, -80, 180, 80],
    { width: 90, height: 40 },
    [0, 10],
    [
      [0, 0, 0],
      [255, 0, 0],
    ],
  );
  const much = (x) => drawn[(20 * 90 + x) * 4 + 3];
  assert.ok(much(89) > 100);
  assert.ok(much(0) > 100, "also on the other side of the 180° line");
  assert.equal(much(45), 0);
});

test("the outline of the world is whole, and has no line along 180°", () => {
  const packed = JSON.parse(
    readFileSync(new URL("../src/lib/fleet-map/outline.json", import.meta.url)),
  );
  const land = landOf(packed);
  assert.ok(land.features.length > 200);
  for (const { geometry } of land.features) {
    const [ring] = geometry.coordinates;
    assert.deepEqual(ring[0], ring.at(-1));
    assert.ok(
      ring.every(([lng, lat]) => Math.abs(lng) <= 180 && Math.abs(lat) <= 85),
    );
  }
  const lines = bordersOf(packed);
  const coast = lines.features.filter((f) => f.properties.kind === "coast");
  assert.ok(coast.length && lines.features.length > coast.length);
  assert.ok(
    coast.every((f) =>
      f.geometry.coordinates.every(
        ([lng], i, all) =>
          !i || Math.abs(lng) < 180 || Math.abs(all[i - 1][0]) < 180,
      ),
    ),
  );
});

test("a device can send every value in a message of its own", () => {
  const highlight = (key) => ({
    id: key,
    name: key,
    unit: "",
    decimals: 0,
    show: "line",
    position: 0,
    sources: [{ profile: "p", key }],
  });
  const device = { device: { profile: "p" }, sensors: [], settings: [] };
  const messages = [
    { at: 1, content: { a: 1 } },
    { at: 2, content: { b: 2 } },
    { at: 3, content: { a: 3 } },
    { at: 9, content: { a: 9, b: 9 } },
  ];
  const at = (moment) =>
    readingsBefore(
      device,
      [highlight("a"), highlight("b")],
      messages,
      moment,
    ).map(({ value }) => value);
  assert.deepEqual(
    [at(0), at(1), at(3), at(10)],
    [[], [1, null], [3, 2], [9, 9]],
  );
});

test("the map shows the main reading of a device, another one, or only its name", () => {
  const readings = ["a", "b"].map((id) => ({ id, state: "ok", value: 1 }));
  assert.equal(onMap(readings, {}).id, "a");
  assert.equal(onMap(readings, { mainReading: "b" }).id, "b");
  assert.equal(onMap(readings, { mainReading: "b", mapReading: "a" }).id, "a");
  assert.equal(onMap(readings, { mapReading: "none" }), undefined);
  assert.equal(onMap(readings, { mapReading: "gone" }).id, "a");
  assert.equal(onMap([], {}), undefined);
});
