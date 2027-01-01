// Looking back at a reading: the points, the words and the scale of time.
import assert from "node:assert/strict";
import { test } from "node:test";
import { drawingOf, loneOnes, ticksOf, timeOf, titleOf, withNew } from "../src/lib/history.ts";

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
  assert.deepEqual(drawingOf(make({})), { x: [], value: [], point: [] });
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
