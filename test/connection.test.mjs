// What a page does when it was cut off for a while. It needs no running app.
import "./support/lib.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { get } from "svelte/store";
const { resume, returned, sessionEnded } = await import("../src/lib/stores/connection.ts");

test("who signs in again on the same page gets what came in meanwhile", () => {
  const seen = [];
  returned.subscribe(() => seen.push(get(sessionEnded)));
  sessionEnded.set(3);
  const before = get(returned);
  resume();
  assert.deepEqual([get(sessionEnded), get(returned) - before], [0, 1]);
  assert.equal(seen.at(-1), 0, "lists load when the session is there again, not before");
});
