// What the page of a device shows of an update over the air, also after a break or a reload.
import assert from "node:assert/strict";
import { test } from "node:test";
import { reported } from "../src/lib/flashing.ts";
import { isRunning, stageAt, storyOf, updateOf, wentBack } from "../src/lib/updates.ts";

const START = Date.parse("2027-01-02T09:00:00Z");
const at = (seconds) => START + seconds * 1000;
/** As the device sends them: [seconds, status, more]. */
const heard = (...all) =>
  all.map(([seconds, status, more]) => ({ at: at(seconds), said: reported({ status, ...more }) }));
const MINUTE = 60;

const BREAK = [
  [0, "started"],
  [10, "progress", { progress: 20 }],
  [20, "progress", { progress: 43 }],
  [80, "waiting", { progress: 43, error: "The connection was lost" }],
  [110, "waiting", { progress: 43, error: "The server can't be reached" }],
  [170, "waiting", { progress: 43, error: "The server can't be reached" }],
];
const stage = (messages, now, heardAt = messages.at(-1)[0]) =>
  stageAt(updateOf(heard(...messages)), at(heardAt), at(now));

test("a break is no end: it waits where it stopped, and goes on", () => {
  const broken = updateOf(heard(...BREAK));
  assert.deepEqual(broken, {
    step: "waiting",
    percent: 43,
    reason: "The server can't be reached",
    since: at(0),
    last: at(170),
  });
  assert.ok(isRunning(stage(BREAK, 175)));

  const on = [...BREAK, [200, "progress", { progress: 46 }]];
  const { step, percent, reason, since } = updateOf(heard(...on));
  assert.deepEqual({ step, percent, reason, since }, { step: "sending", percent: 46, reason: undefined, since: at(0) });
  assert.equal(updateOf(heard(...on, [300, "rebooting"])).step, "trial");
  assert.equal(updateOf(heard(...on, [300, "rebooting"], [330, "complete"])).step, "done");
});

test("a device without a connection can't say so, so silence counts", () => {
  const messages = BREAK.slice(0, 3);
  assert.equal(stage(messages, 50), "sending", "half a minute is normal over a SIM card");
  assert.equal(stage(messages, 90), "quiet");
  assert.ok(isRunning(stage(messages, 90)));
  assert.equal(updateOf(heard(...messages)).percent, 43);
  // One that waits says it itself, and a new firmware needs a while to come back.
  assert.equal(stage(BREAK, 300), "waiting");
  assert.equal(stage([...messages, [60, "rebooting"]], 600), "trial");
});

test("after more than an hour nobody knows how it ended, until the device says it", () => {
  assert.equal(stage(BREAK.slice(0, 1), 74 * MINUTE), "quiet");
  assert.equal(stage(BREAK.slice(0, 1), 76 * MINUTE), "unknown");
  assert.ok(!isRunning("unknown"));
  // The trial of the new firmware has an hour of its own.
  const late = [...BREAK, [60 * MINUTE, "rebooting"]];
  assert.equal(stage(late, 100 * MINUTE), "trial");
  const back = [...late, [121 * MINUTE, "failed", { code: 500, error: "Rolled back" }]];
  assert.equal(stage(back, 500 * MINUTE), "failed");
  assert.ok(wentBack(updateOf(heard(...back)).reason));
  assert.ok(!wentBack() && !wentBack("The server is busy"));
});

test("only the newest update counts", () => {
  const before = [[0, "started"], [50, "failed", { error: "No space" }]];
  assert.equal(updateOf(heard(...before)).step, "failed");
  assert.deepEqual(updateOf(heard(...before, [90, "started"])), { step: "sending", since: at(90), last: at(90) });
  // What comes after an end is about something else.
  assert.equal(updateOf(heard([0, "started"], [30, "rebooting"], [60, "complete"], [70, "failed"])).step, "done");
  // A list that begins in the middle is good enough.
  assert.deepEqual(updateOf(heard([20, "progress", { progress: 9 }], [30, "progress", { progress: 12 }])), {
    step: "sending",
    percent: 12,
    since: at(20),
    last: at(30),
  });
});

test("an end without an update is no update, but one that was asked for can be refused at once", () => {
  assert.equal(updateOf([]), undefined);
  assert.equal(updateOf(heard([0, "failed", { error: "Rolled back" }], [5, "complete"])), undefined);
  assert.deepEqual(updateOf([], at(0)), { step: "sending", asked: true, since: at(0), last: at(0) });
  const refused = updateOf(heard([4, "failed", { code: 500, error: "Host not allowed" }]), at(0));
  assert.deepEqual([refused.step, refused.reason, refused.code], ["failed", "Host not allowed", 500]);
  assert.equal(updateOf(heard([4, "started"]), at(0)).asked, undefined);
});

test("the log says each thing once", () => {
  const more = [...BREAK, [200, "progress", { progress: 46 }], [210, "progress", { progress: 50 }], [300, "rebooting"], [330, "complete"]];
  assert.deepEqual(
    storyOf(heard(...more)).map(({ status, reason }) => reason ?? status),
    ["started", "The connection was lost", "The server can't be reached", "progress", "rebooting", "complete"],
  );
});
