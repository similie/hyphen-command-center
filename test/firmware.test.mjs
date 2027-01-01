import assert from "node:assert/strict";
import { test } from "node:test";
import { boardsOf, megabytes, onBoard, trialOf } from "../src/lib/firmware.ts";

const order = "0d9d2f0e-1111-4222-8333-444455556666";
const other = "0d9d2f0e-1111-4222-8333-444455557777";

test("a board only counts as ready for finished firmware when it says so itself", () => {
  assert.deepEqual(onBoard({ own: true, signed: true }), { own: true, signed: true });
  for (const unknown of [undefined, null, {}, { own: "true", signed: 1 }]) {
    assert.deepEqual(onBoard(unknown), { own: false, signed: false });
  }
});

test("the kinds of board are each there once, with the one a profile has already", () => {
  const versions = ["b", "a", "b"].map((board) => ({ board }));
  assert.deepEqual(boardsOf(versions), ["a", "b"]);
  assert.deepEqual(boardsOf(versions, "c"), ["a", "b", "c"]);
  assert.deepEqual(boardsOf([], null), []);
});

test("how new settings went comes from the device", () => {
  assert.equal(trialOf(order, "confirmed", `${order} kept`), "kept");
  assert.equal(trialOf(order, "confirmed", `${order} kept unused`), "unused");
  for (const why of ["wifi", "offline", "restart"]) {
    assert.equal(trialOf(order, "confirmed", `${order} back ${why}`), why);
  }
  assert.equal(trialOf(order, "confirmed", `${order} back`), "back");
  assert.equal(trialOf(order, "confirmed", `${order} back something new`), "back");
});

test("until then it says no more than is known", () => {
  assert.equal(trialOf(order, "confirmed"), "trying");
  assert.equal(trialOf(order, "sent", `${order} trial`), "trying", "its news can be quicker than its answer");
  assert.equal(trialOf(order, "confirmed", `${other} kept`), "trying", "that was about the order before");
  for (const stage of ["waiting", "sent", "refused", "silent", "unsent", "canceled"]) {
    assert.equal(trialOf(order, stage, `${other} kept`), undefined, stage);
  }
  // The answer got lost, and still the device did it.
  assert.equal(trialOf(order, "silent", `${order} kept`), "kept");
});

test("a size is easy to read", () => {
  assert.equal(megabytes(2_251_000, "en"), "2.3 MB");
  assert.equal(megabytes(3_000_000, "de"), "3 MB");
});
