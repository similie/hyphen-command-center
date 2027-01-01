// Looking back at a reading: the points, the words and the scale of time.
import assert from "node:assert/strict";
import { test } from "node:test";
import { aligned, barsFit, besides, coloursFor, drawingOf, graphsOf, loneOnes, nearest, rowsOf, spanOf, ticksOf, timeOf, titleOf, withNew } from "../src/lib/history.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const START = Date.parse("2026-12-30T00:00:00Z");
const make = (rest) => ({ device: "d", reading: "r", range: "day", on: null, before: null, after: null, zone: "UTC", from: START, to: START + DAY, overTime: "average", step: "reading", at: [], value: [], whole: null, filling: false, ...rest });
const every = (pause, count, from = START) => Array.from({ length: count }, (_, i) => from + i * pause);

test("a silence is a gap in the line, and not a line across it", () => {
  const at = [START, START + MINUTE, START + 2 * MINUTE, START + 30 * MINUTE, START + 31 * MINUTE];
  const drawing = drawingOf(make({ at, value: [1, 2, 3, 4, 5] }));
  assert.deepEqual(drawing.value, [1, 2, 3, null, 4, 5]);
  assert.deepEqual(drawing.point, [0, 1, 2, -1, 3, 4]);
  assert.ok(drawing.x.every((x, i) => !i || x > drawing.x[i - 1]), "always one after the other");
});

test("two readings from the same moment are both there", () => {
  const drawing = drawingOf(make({ at: [START, START, START + MINUTE], value: [1, 2, 3] }));
  assert.deepEqual(drawing.value, [1, 2, 3]);
  assert.ok(drawing.x[1] > drawing.x[0]);
});

test("a step is drawn in its middle, in the unit somebody wants", () => {
  const drawing = drawingOf(make({ step: "hour", at: every(HOUR, 24), value: [10, null, ...Array(22).fill(0)], low: Array(24).fill(0), high: Array(24).fill(20) }), (c) => c * 1.8 + 32);
  assert.equal(drawing.x[0], START + HOUR / 2);
  assert.equal(drawing.x.at(-1), START + 23.5 * HOUR, "the last one ends with the day");
  assert.deepEqual(drawing.value.slice(0, 3), [50, null, 32]);
  assert.deepEqual([drawing.low[0], drawing.high[0]], [32, 68]);
});

test("nothing to draw is no problem", () => {
  assert.deepEqual(drawingOf(make({})), { x: [], value: [], point: [], reach: DAY / 48 });
  assert.deepEqual(drawingOf(make({ at: [START], value: [1] })).x, [START]);
  assert.deepEqual(ticksOf(make({ range: "week", step: "hour" }), "UTC", 5), []);
});

test("one with nothing beside it gets a dot", () => {
  assert.deepEqual(loneOnes([1, null, 2, 3, null, null, 4]), [0, 6]);
  assert.deepEqual(loneOnes([1]), [0]);
  assert.deepEqual(loneOnes([null, 1, 2]), []);
});

test("the last 24 hours move along with what comes in, and nothing else does", () => {
  const last = make({ at: [START, START + HOUR], value: [1, 2] });
  const moved = withNew(last, START + DAY + MINUTE, 3);
  assert.deepEqual(moved.at, [START + HOUR, START + DAY + MINUTE]);
  assert.deepEqual(moved.value, [2, 3]);
  assert.deepEqual([moved.from, moved.to], [START + MINUTE, START + DAY + MINUTE]);
  assert.equal(withNew(last, START + HOUR, 3), last, "it is there already");
  const past = make({ on: "2026-12-30", at: [START], value: [1] });
  assert.equal(withNew(past, START + 2 * DAY, 3), past);
  const week = make({ range: "week", step: "hour", at: [START], value: [1] });
  assert.equal(withNew(week, START + 2 * DAY, 3), week);
});

test("what is on the screen has a name", () => {
  const now = Date.parse("2027-01-01T05:00:00Z");
  const title = (range, on, locale = "en-US") => titleOf({ range, on }, now, locale);
  assert.equal(title("day", null), "");
  assert.equal(title("day", "2026-12-30"), "Wednesday, December 30, 2026");
  assert.equal(title("day", "2027-01-01"), "Friday, January 1");
  assert.match(title("week", "2026-12-28"), /^Dec 28, 2026\s–\sJan 3, 2027$/);
  assert.equal(title("month", "2026-12-01"), "December 2026");
  assert.equal(title("year", "2026-01-01"), "2026");
  assert.equal(title("month", "2026-12-01", "pt"), "dezembro de 2026");
});

test("a point says when it was, in the zone", () => {
  const zone = "Asia/Kathmandu";
  const from = Date.parse("2026-12-29T18:15:00Z");
  const hours = make({ range: "week", step: "hour", from, to: from + 2 * HOUR, at: every(HOUR, 2, from), value: [1, 2] });
  assert.match(timeOf(hours, 1, zone, "en-US"), /^Wed, Dec 30, 01:00\s–\s02:00$/);
  const days = make({ range: "month", step: "day", from, to: from + DAY, at: [from], value: [1] });
  assert.equal(timeOf(days, 0, zone, "en-US"), "Wed, Dec 30");
  assert.equal(timeOf({ ...days, range: "year" }, 0, zone, "en-US"), "Wed, Dec 30, 2026");
  assert.equal(timeOf({ ...days, range: "year", step: "month" }, 0, zone, "en-US"), "December 2026");
  assert.equal(timeOf(make({ at: [from + MINUTE] }), 0, zone, "en-US"), "Wed 00:01");
  assert.equal(timeOf(make({ on: "2026-12-30", at: [from + MINUTE] }), 0, zone, "en-US"), "00:01");
});

test("the scale has whole hours of the zone, and not too many", () => {
  for (const zone of ["UTC", "Asia/Dili", "Asia/Kathmandu", "Asia/Kolkata", "America/St_Johns"]) {
    for (const room of [2, 4, 9, 14]) {
      const ticks = ticksOf(make({ from: START + 7 * MINUTE, to: START + DAY + 7 * MINUTE }), zone, room, "en-GB");
      assert.ok(ticks.length >= 1 && ticks.length <= room + 1, `${zone} ${room}: ${ticks.length}`);
      assert.ok(ticks.every(({ label }) => label.endsWith(":00")), `${zone}: ${ticks.map(({ label }) => label)}`);
    }
  }
});

test("days and months are named where they are", () => {
  const week = make({ range: "week", step: "hour", to: START + 7 * DAY, at: every(HOUR, 7 * 24), value: [] });
  const days = ticksOf(week, "UTC", 20, "en-US");
  assert.equal(days.length, 7);
  assert.deepEqual(days.map(({ at }) => at), every(DAY, 7));
  assert.ok(ticksOf(week, "UTC", 4, "en-US").length <= 4);
  const month = make({ range: "month", step: "day", to: START + 30 * DAY, at: every(DAY, 30), value: [] });
  const [first] = ticksOf(month, "UTC", 8, "en-US");
  assert.deepEqual(first, { at: START + DAY / 2, label: "Dec 30" });
  const from = Date.parse("2026-01-01T00:00:00Z");
  const year = make({ range: "year", step: "day", from, to: from + 365 * DAY, at: every(DAY, 365, from), value: [] });
  assert.deepEqual(ticksOf(year, "UTC", 12, "en-US").map(({ label }) => label).join(" "), "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec");
  const starts = Array.from({ length: 12 }, (_, i) => Date.UTC(2026, i));
  const bars = ticksOf(make({ range: "year", step: "month", from, to: from + 365 * DAY, at: starts, value: [] }), "UTC", 12, "en-US");
  assert.equal(bars[0].at, from + 15.5 * DAY, "under the middle of its bar");
});

// ---------- several in one graph
test("somebody who points beside a reading means it, and in a silence means nothing", () => {
  const drawing = drawingOf(make({ at: [START, START + MINUTE, START + 2 * MINUTE, START + 60 * MINUTE], value: [1, null, 3, 4] }));
  const at = (time) => drawing.value[nearest(drawing, time)];
  assert.equal(at(START + 20_000), 1);
  assert.equal(at(START + 1.9 * MINUTE), 3);
  assert.equal(at(START + 20 * MINUTE), undefined, "nobody knows what it was then");
  assert.equal(at(START + 59 * MINUTE), 4);
  assert.equal(drawing.value[nearest(drawing, START + 20 * MINUTE, Infinity)], 3);
  const hours = drawingOf(make({ step: "hour", at: every(HOUR, 24), value: [5, null, ...Array(22).fill(7)] }));
  assert.equal(hours.value[nearest(hours, START + 50 * MINUTE)], 5);
  assert.equal(nearest(hours, START + 1.5 * HOUR), undefined, "an hour without a value isn't the one beside it");
  assert.equal(nearest(drawingOf(make({})), START), undefined);
});

test("lines of other moments share one scale of time, and only a silence is a gap", () => {
  const [x, a, b] = aligned([{ x: [1, 3, 4], columns: [[10, null, 30]] }, { x: [2, 3], columns: [[5, 6]] }]);
  assert.deepEqual(x, [1, 2, 3, 4]);
  assert.deepEqual(a, [10, undefined, null, 30]);
  assert.deepEqual(b, [undefined, 5, 6, undefined]);
  assert.deepEqual(aligned([]), [[]]);
});

test("bars stand beside each other inside their step, and become lines when they get too thin", () => {
  for (const count of [1, 2, 3, 4]) {
    const all = Array.from({ length: count }, (_, i) => besides(count, i));
    for (const [i, { shift, width }] of all.entries()) {
      assert.ok(Math.abs(shift) + width / 2 <= 0.5, `${count}: inside the step`);
      if (i) assert.ok(shift - all[i - 1].shift > width, `${count}: with room between them`);
    }
    assert.ok(Math.abs(all.reduce((sum, { shift }) => sum + shift, 0)) < 1e-9);
  }
  assert.ok(barsFit(1, 365, 300), "one alone is as it was");
  assert.ok(barsFit(4, 30, 800));
  assert.ok(!barsFit(4, 30, 330));
  assert.ok(!barsFit(5, 7, 800), "there are only four colours without dashes");
});

test("a line keeps its colour when others come and go", () => {
  const first = coloursFor(new Map(), ["a", "b", "c"]);
  assert.deepEqual([...first], [["a", 0], ["b", 1], ["c", 2]]);
  const second = coloursFor(first, ["a", "c"]);
  assert.deepEqual([...second], [["a", 0], ["c", 2]]);
  assert.deepEqual(Object.fromEntries(coloursFor(second, ["a", "d", "c", "e"])), { a: 0, c: 2, d: 1, e: 3 });
});

test("only what can share a scale shares a graph", () => {
  const line = (id, unit, show = "line", overTime = "average") => ({ reading: { id, unit, show }, history: { overTime } });
  const ids = (...lines) => graphsOf(lines).map((graph) => graph.map(({ reading }) => reading.id));
  assert.deepEqual(ids(line("air * t", "°C"), line("soil * s", "°C")), [["air * t", "soil * s"]]);
  assert.deepEqual(ids(line("air * t", "°C"), line("wet * h", "%"), line("soil * s", "°C")), [["air * t", "soil * s"], ["wet * h"]]);
  assert.deepEqual(ids(line("rain * r", "mm", "bar", "total"), line("level * l", "mm")), [["rain * r"], ["level * l"]]);
  assert.deepEqual(ids(line("ph * p", ""), line("count * c", "")), [["ph * p"], ["count * c"]], "no unit isn't the same unit");
  assert.deepEqual(ids(line("ph a:1 p", ""), line("ph a:2 p", "")), [["ph a:1 p", "ph a:2 p"]]);
  assert.deepEqual(spanOf([{ from: 2, to: 5 }, { from: 1, to: 4 }]), { from: 1, to: 5 });
});

test("the table has a row for each step, and for each reading when they are from other moments", () => {
  const days = (value) => make({ range: "week", step: "day", at: every(DAY, 3), value });
  assert.deepEqual(rowsOf([days([1, null, null]), days([4, null, 6])]), { together: true, rows: [[{ line: 1, i: 2 }], [{ line: 0, i: 0 }, { line: 1, i: 0 }]] });
  const mixed = rowsOf([make({ at: [START, START + HOUR], value: [1, null] }), make({ at: [START + MINUTE], value: [2] })]);
  assert.deepEqual(mixed, { together: false, rows: [[{ line: 1, i: 0 }], [{ line: 0, i: 0 }]] });
  assert.equal(rowsOf([days([1, 2, 3]), make({ range: "week", step: "hour", at: every(HOUR, 3), value: [1, 2, 3] })]).together, false);
  assert.deepEqual(rowsOf([]), { together: false, rows: [] });
});
