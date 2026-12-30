// What a card says while somebody tries a flow or watches it. It needs no running app.
import "./support/lib.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
const { cameTo, liveState, trialState, wentAlong, writes } = await import("../src/lib/flows/states.ts");
const { answerWords, logWords, nameOf, problemWords, startWords, summaryOf, tookWords } = await import("../src/lib/flows/words.ts");

const drawing = {
  format: 1,
  start: { from: { kind: "everything" }, topics: [] },
  steps: [
    { id: "ask", kind: "ask", settings: { as: "limit" } },
    { id: "check", kind: "condition", settings: {} },
    { id: "each", kind: "each", settings: {} },
    { id: "changed", kind: "changed", settings: {} },
    { id: "wait", kind: "wait", settings: {} },
    { id: "send", kind: "send", settings: {} },
  ],
  wires: [["start", "ask"], ["ask", "check"], ["check", "each", "yes"], ["each", "send"], ["check", "changed", "no"], ["changed", "wait"], ["wait", "send"]].map(([from, to, out]) => ({ from, to, ...(out && { out }) })),
};
const item = { message: { t: 1 }, found: {} };
const trial = (steps, more) => ({ taken: true, wires: {}, steps: Object.fromEntries(Object.entries(steps).map(([id, visits]) => [id, { count: visits.length, visits: visits.map((visit) => ({ came: item, problems: [], ...visit })) }])), ...more });
const tried = (id, ...visits) => {
  const { words, tone, dim } = trialState(drawing, trial(visits.length ? { [id]: visits } : {}), id);
  return [words, tone, ...(dim ? ["dim"] : [])];
};

test("in a trial, a card says what its step made of the message", () => {
  assert.deepEqual(tried("start"), ["The message comes in", "good"]);
  assert.equal(trialState(drawing, trial({}, { taken: false }), "start").tone, "warn");
  assert.deepEqual(tried("send"), ["", "plain", "dim"], "nothing came here");
  assert.deepEqual(tried("ask", { asks: { kind: "request" } }), ["Needs an answer to go on", "warn"]);
  assert.deepEqual(tried("ask", { asks: { kind: "request" }, went: [item] }), ["Answer", "good"]);
  assert.deepEqual(tried("check", { went: [{ ...item, out: "yes" }] }), ["Yes", "good"]);
  assert.deepEqual(tried("each", { went: [item, item, item] }), ["3 messages", "good"]);
  assert.deepEqual(tried("each", { went: [] }), ["The list is empty", "plain"]);
  assert.deepEqual(tried("changed", { went: [] }), ["The same as before, so it stops here", "plain"]);
  assert.deepEqual(tried("wait", { waits: { kind: "wait", seconds: 300 }, went: [item] }), ["Would wait for 5 minutes", "good"]);
  assert.deepEqual(tried("send", { sends: { kind: "request" } }), ["Would be sent", "good"]);
  assert.deepEqual(tried("send", { sends: {} }, { sends: {} }), ["Would be sent · 2 messages", "good"]);
  assert.deepEqual(tried("send", { sends: {}, answer: { from: "nobody" } }), ["Needs an answer to go on", "warn"]);
  assert.deepEqual(tried("send", { sends: {}, went: [item], answer: { from: "last" } }), ["Would be sent", "good"]);
});

test("a problem is said before anything else, and a warning before what went well", () => {
  const problem = { code: "not_list", values: {}, text: "x" };
  const warning = { code: "not_always_there", values: { reference: "found.a" }, text: "y", warning: true };
  assert.deepEqual(tried("each", { went: [item], problems: [warning] })[1], "warn");
  assert.deepEqual(tried("each", { problems: [warning, problem] }), ["This isn't a list", "bad"]);
  assert.equal(problemWords({ code: "failed", values: {}, text: "404 Not Found" }), "404 Not Found", "what another system said stays as it is");
});

test("live, a card says what needs somebody first", () => {
  const step = (more) => ({ sent: 0, failed: 0, trying: 0, held: 0, ...more });
  const live = { hours: 24, came: 7, past: [], wires: { "start>ask": 7, "check:no>changed": 3, "check:yes>each": 4, "each>send": 8, "wait>send": 1 }, steps: { send: step({ sent: 9, trying: 2, failed: 1 }), wait: step({ held: 2 }) } };
  const says = (id, more = {}) => {
    const { words, tone, dim } = liveState(drawing, { ...live, ...more }, id);
    return [words, tone, ...(dim ? ["dim"] : [])];
  };
  assert.deepEqual(says("start"), ["7 messages", "plain"]);
  assert.deepEqual(says("send"), ["1 not delivered", "bad"]);
  assert.deepEqual(says("send", { steps: { send: step({ sent: 9, trying: 2 }) } }), ["2 are tried again", "warn"]);
  assert.deepEqual(says("send", { steps: { send: step({ sent: 9 }) } }), ["9 sent", "good"]);
  assert.deepEqual(says("send", { steps: {} }), ["Nothing sent", "plain", "dim"]);
  assert.deepEqual(says("each", { steps: { each: step({ failed: 1 }) } }), ["1 stopped here", "bad"]);
  assert.deepEqual(says("wait"), ["2 wait now", "plain"]);
  assert.deepEqual(says("check"), ["0 messages", "plain", "dim"]);
  assert.deepEqual([wentAlong(live.wires, drawing.wires[4]), wentAlong(undefined, drawing.wires[0]), cameTo(drawing, live.wires, "send")], [3, 0, 9]);
});

test("an answer says at a glance what came back", () => {
  const says = (text, reason) => answerWords({ text, reason });
  assert.deepEqual([says('{"id": 7}'), says("OK"), says("[]"), says(""), says(undefined), says("null")], ['{"id":7}', "OK", "An empty list", "Nothing in it", "Nothing in it", "Nothing in it"]);
  assert.equal(says("busy", "503 Service Unavailable: busy"), "503 Service Unavailable: busy");
  assert.deepEqual([tookWords(340, "en"), tookWords(5170, "en")], ["340 ms", "5.2 sec"]);
});

test("a flow can start from what another system answers", () => {
  const from = (id) => ({ ...drawing, start: { from: { kind: "connection", id }, topics: [] } });
  const around = { places: {}, connections: [{ id: "one", name: "My Parabl" }] };
  assert.deepEqual([startWords(from("one"), around), startWords(from("gone"), around), startWords(from(undefined), around)], ["What My Parabl answers", "A connection that was deleted", ""]);
  assert.deepEqual([nameOf(from("one"), "start"), nameOf(drawing, "start")], ["Answer", "Device message"]);
});

test("a log step says that it wrote something down", () => {
  const one = { ...drawing, steps: [{ id: "log", kind: "log", settings: {} }] };
  const went = [item];
  const said = (visits) => trialState(one, trial({ log: visits }), "log").words;
  assert.equal(said([{ logged: [item.message], went }]), "In the log");
  assert.equal(said([{ logged: [1], went }, { logged: [2], went }]), "In the log · 2 messages");
  const around = { highlights: [] };
  assert.equal(summaryOf(one.steps[0], around), "The whole message");
  assert.equal(summaryOf({ ...one.steps[0], settings: { value: "{{ message.payload.t }}" } }, around), "payload.t");
});

test("only steps that write something down have a log", () => {
  const code = (text) => writes({ id: "code", kind: "code", settings: { code: text } });
  assert.deepEqual([code("return message;"), code('console.log("a"); return message;')], [false, true]);
  assert.deepEqual([writes({ id: "log", kind: "log", settings: {} }), writes(drawing.steps[0])], [true, false]);
});

test("one line of the log is easy to read", () => {
  assert.equal(logWords({ text: '{"t":3}' }), '{"t":3}');
  assert.equal(logWords({ text: '"level 3"' }), "level 3");
  assert.equal(logWords({ text: "21.5" }), "21.5");
  assert.equal(logWords({ text: "" }), "This value wasn't there");
  assert.equal(logWords({ text: '{"long":"xx', cut: true }), '{"long":"xx…');
});
