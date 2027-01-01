// What the devices of a site have in common, and which of them are in the graph.
import assert from "node:assert/strict";
import { test } from "node:test";
import "./support/lib.mjs";
const { firstLines, valuesOf } = await import("../src/lib/site-readings.ts");

const highlights = [
  { id: "rain", name: "Rain", show: "bar", position: 2 },
  { id: "air", name: "Air temperature", show: "line", position: 1 },
  { id: "soil", name: "Soil moisture", show: "line", position: 3 },
  { id: "battery", name: "Battery", show: "number", position: 0 },
  { id: "wind", name: "Wind", show: "line", position: 4 },
];
const reading = (highlight, rest) => ({ id: `${highlight} * x`, highlight, label: highlights.find(({ id }) => id === highlight).name, show: "line", state: "ok", ...rest });
const device = (name, ...readings) => ({ device: { id: name.toLowerCase(), name }, readings });
const here = [
  device("North", reading("air"), reading("battery"), reading("wind", { state: "missing" })),
  device("South", reading("soil", { id: "soil a:1 x", label: "Soil moisture, 10 cm deep", sensorKey: "a:1" }), reading("soil", { id: "soil a:2 x", label: "Deep down", sensorKey: "a:2", state: "missing" }), reading("rain", { show: "number" })),
  device("West", reading("soil", { label: "Ground", sensorKey: "a:0" }), reading("rain")),
  device("East", reading("rain", { state: "none" })),
];

test("what most devices measure comes first, and plain numbers aren't a graph", () => {
  const values = valuesOf(here, highlights);
  assert.deepEqual(values.map(({ id }) => id), ["rain", "soil", "air"], "nobody sends the wind");
  assert.ok(values[0].lines.every(({ reading }) => reading.show === "bar"), "one device can't look another way here");
});

test("a line is called after its device, and after the place when there are several", () => {
  const soil = valuesOf(here, highlights).find(({ id }) => id === "soil");
  assert.deepEqual(soil.lines.map(({ label }) => label), ["South, 10 cm deep", "South, Deep down", "West"]);
  assert.equal(new Set(soil.lines.map(({ key }) => key)).size, 3);
});

test("a device keeps its key for another value, so it keeps its colour", () => {
  const keyOf = (id) => valuesOf(here, highlights).find((one) => one.id === id).lines.find(({ device }) => device === "west").key;
  assert.equal(keyOf("soil"), keyOf("rain"));
});

test("the graph begins with who measures now, in the order of the list", () => {
  const line = (key, state, heard = Date.now()) => ({ key, reading: { state }, heard });
  const lines = [line("a", "missing"), line("b", "ok"), line("c", "none"), line("d", "ok")];
  assert.deepEqual(firstLines(lines, 3, new Set()), ["b", "c", "d"]);
  assert.deepEqual(firstLines(lines, 3, new Set(["b"])), ["a", "c", "d"]);
  assert.deepEqual(firstLines(lines, 8, new Set()), ["a", "b", "c", "d"]);
  assert.deepEqual(valuesOf([], highlights), []);

  const ago = (days) => Date.now() - days * 24 * 60 * 60_000;
  const old = [line("a", "ok", 0), line("b", "ok", ago(90)), line("c", "ok", ago(0.5)), line("d", "ok", ago(3)), line("e", "ok", ago(0))];
  assert.deepEqual(firstLines(old, 2, new Set()), ["c", "e"], "an old value isn't measured now");
  assert.deepEqual(firstLines(old, 3, new Set()), ["c", "d", "e"], "then who was heard last");
  const heard = "2027-01-01T00:00:00.000Z";
  const [{ lines: [one] }] = valuesOf([{ ...here[0], message: { receivedAt: heard } }], highlights);
  assert.equal(one.heard, Date.parse(heard));
});
