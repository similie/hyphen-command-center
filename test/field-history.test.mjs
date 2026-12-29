// How a visit from the phone app reads on the device page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { changesIn, verdictOf } from "../src/lib/field/history.ts";

const height = (more) => ({ kind: "offset", key: "down:35", parameter: "dist", label: "Water level", unit: "m", from: 4.2, to: 4.22, read: 1.42, saved: true, ...more });
const about = (_type, name) => ({ setPublicationInterval: { description: "How often it sends", input: { kind: "number", unit: "minutes" } }, setWifi: { description: null, input: { kind: "text", secret: true } } })[name];
const say = (changes) => changesIn({ changes }, about).map(({ what, text, isOpen }) => [what, text.id, text.values, isOpen]);

test("a height says what was read and what it became", () => {
  assert.deepEqual(say([height()]), [["Water level", "Set to {read}. Added to the reading: {to}, before {from}.", { read: "1.42 m", from: "4.2 m", to: "4.22 m" }, false]]);
  assert.deepEqual(say([height({ from: null, read: undefined, unit: undefined })]), [["Water level", "Set to {to}", { to: "4.22" }, false]]);
});

test("a height that wasn't saved says why, because the reading in Command Center is another one", () => {
  assert.deepEqual(say([height({ saved: false, now: 5 })]), [["Water level", "Not saved, because someone changed it meanwhile. It is {now} now, and would have been {to}.", { now: "5 m", to: "4.22 m" }, true]]);
  assert.deepEqual(say([height({ saved: false })]), [["Water level", "Not saved. The device or the highlight changed meanwhile. It would have been {to}.", { to: "4.22 m" }, true]]);
});

test("a function says its value and answer, and never a password", () => {
  assert.deepEqual(say([
    { kind: "call", name: "setPublicationInterval", value: "5", answer: "1" },
    { kind: "call", name: "setWifi", answer: "1" },
    { kind: "call", name: "setPublicationInterval", value: "5", answer: null },
    { kind: "call", name: "mystery", answer: "0" },
  ]), [
    ["Set publication interval", "{value}, and the device answered {answer}", { value: "5 minutes", answer: "1" }, false],
    ["Set wifi", "The device answered {answer}", { answer: "1" }, false],
    ["Set publication interval", "{value}, without an answer", { value: "5 minutes" }, true],
    ["Mystery", "The device answered {answer}", { answer: "0" }, false],
  ]);
});

test("one word for how the device was left", () => {
  assert.equal(verdictOf({ checks: { ready: true, status: { online: true }, readings: [] } }), "ready");
  assert.equal(verdictOf({ checks: { ready: false, status: { online: false }, readings: [] } }), "attention");
  assert.equal(verdictOf({ checks: { ready: false, status: {}, readings: [] } }), "unknown");
});
