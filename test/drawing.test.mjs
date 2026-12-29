// What can be done to the drawing of a flow. It needs no running app.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CARD, START, addStep, arrange, changeStep, connect, disconnect, duplicate, emptyDrawing, firstSends, heightOf, move, placesOf, removeSteps, tidy, whyNoWire, wireId, worksLike } from "../src/lib/flows/drawing.ts";
import { bodyFrom, bodyText, contentAt, fieldsAt, fieldsIn, foundBefore, inUnit, parsePath, pathOf, readAt, referenceIn, samplesFrom, topicFits, usualPlaces } from "../src/lib/flows/values.ts";
import { actionsFor, answersOn, hostOf, signInFields, signInsOf } from "../src/lib/flows/services.ts";

const draw = (...kinds) => {
  let drawing = emptyDrawing();
  let after = START;
  const ids = [];
  for (const one of kinds) {
    const [kind, settings] = Array.isArray(one) ? one : [one, {}];
    ({ drawing, id: after } = addStep(drawing, { kind, settings }, { after }));
    ids.push(after);
  }
  return [drawing, ...ids];
};
const ways = ({ wires }) => wires.map(wireId).sort();
const crowded = (drawing) => {
  const places = Object.entries(placesOf(drawing));
  return places.flatMap(([a, p], i) => places.slice(i + 1).filter(([b, q]) =>
    Math.abs(p.x - q.x) < CARD.width && p.y < q.y + heightOf(drawing, b) && q.y < p.y + heightOf(drawing, a)).map(([b]) => `${a} over ${b}`));
};

test("a step comes after another one, or between two", () => {
  const [drawing, wait, send] = draw("wait", "send");
  assert.deepEqual(ways(drawing), [`${START}>>${wait}`, `${wait}>>${send}`].sort());
  const { drawing: next, id } = addStep(drawing, { kind: "condition" }, { on: { from: wait, to: send } });
  assert.deepEqual(ways(next), [`${START}>>${wait}`, `${wait}>>${id}`, `${id}>yes>${send}`].sort());
  assert.deepEqual(crowded(next), [], "the rest moves over");
  assert.equal(drawing.steps.length, 2, "the old drawing is still there, for undo");
  // The next step doesn't wait for one that sends.
  const beside = addStep(drawing, { kind: "send" }, { on: { from: wait, to: send } });
  assert.deepEqual(ways(beside.drawing), [...ways(drawing), `${wait}>>${beside.id}`].sort());
  assert.deepEqual(crowded(beside.drawing), []);
});

test("many steps after one another never lie on each other", () => {
  let [drawing, first] = draw("condition");
  for (const out of ["yes", "no", "no", "yes"]) ({ drawing } = addStep(drawing, { kind: "send" }, { after: first, out }));
  ({ drawing } = addStep(drawing, { kind: "wait" }, { at: { x: 0, y: 0 } }));
  assert.deepEqual(crowded(drawing), []);
  const last = drawing.steps.at(-1).id;
  for (let i = 0; i < 5; i++) ({ drawing } = duplicate(drawing, last));
  assert.deepEqual(crowded(drawing), []);
  assert.deepEqual(crowded(tidy(drawing)), []);
});

test("a wire can't go back, twice, or to nowhere", () => {
  const [drawing, condition, wait, send] = draw("condition", "wait", "send");
  const why = (from, to, out) => whyNoWire(drawing, { from, to, out });
  assert.equal(why(wait, wait), "itself");
  assert.equal(why(wait, START), "start");
  assert.equal(why(wait, condition), "circle");
  assert.equal(why(wait, send), "twice");
  assert.equal(why(send, wait), "circle", "an answer can't go back either");
  assert.equal(why(condition, send), "end", "it has yes and no");
  assert.equal(why(condition, "gone", "no"), "end");
  assert.equal(why(condition, send, "no"), undefined);
  assert.equal(connect(drawing, { from: wait, to: condition }), drawing);
  const joined = connect(drawing, { from: condition, out: "no", to: send });
  assert.equal(joined.wires.length, 4);
  assert.deepEqual(disconnect(joined, { from: condition, out: "no", to: send }).wires, drawing.wires);
});

test("taking a step out joins what was around it, when that is clear", () => {
  const [drawing, wait, code, send] = draw("wait", "code", "send");
  assert.deepEqual(ways(removeSteps(drawing, [code])), [`${START}>>${wait}`, `${wait}>>${send}`].sort());
  assert.deepEqual(ways(removeSteps(drawing, [wait, code])), [`${START}>>${send}`]);
  assert.deepEqual(removeSteps(drawing, [START]), drawing, "the start stays");
  // Behind a step that sends comes an answer. Without it, that would be the message.
  const [answered, first, next] = draw("send", "send");
  assert.deepEqual(ways(answered), [`${START}>>${first}`, `${first}>>${next}`].sort());
  assert.deepEqual(removeSteps(answered, [first]).wires, []);
  assert.deepEqual(firstSends(answered).map(({ id }) => id), [first], "the other one gets its answer");
  // Yes and no go to different places. Sending to both would be a surprise.
  const [two, condition, yes] = draw("condition", "send");
  const { drawing: both } = addStep(two, { kind: "send" }, { after: condition, out: "no" });
  assert.deepEqual(removeSteps(both, [condition]).wires, []);
  assert.ok(!(condition in removeSteps(both, [condition]).layout));
  assert.ok(yes);
});

test("a path that is gone takes its wire along", () => {
  const paths = (...ids) => ({ paths: ids.map((id) => ({ id })) });
  let [drawing, step] = draw(["paths", paths("a", "b")]);
  for (const out of ["a", "b", "other"]) ({ drawing } = addStep(drawing, { kind: "send" }, { after: step, out }));
  const next = changeStep(drawing, step, { settings: paths("b") });
  assert.deepEqual(next.wires.filter(({ from }) => from === step).map(({ out }) => out), ["b", "other"]);
  const other = changeStep(next, step, { title: "By size", settings: { take: undefined } });
  assert.deepEqual([other.steps[0].title, "take" in other.steps[0].settings], ["By size", false]);
});

test("a drawing without places gets them, also with a circle", () => {
  const steps = ["a", "b", "c", "d"].map((id) => ({ id, kind: "wait", settings: {} }));
  const wires = [["start", "a"], ["a", "b"], ["b", "c"], ["c", "a"], ["a", "d"], ["gone", "d"]].map(([from, to]) => ({ from, to }));
  const drawing = { ...emptyDrawing(), steps, wires };
  assert.deepEqual(crowded(drawing), []);
  const places = arrange({ ...drawing, wires: wires.filter(({ from }) => from !== "c") });
  assert.deepEqual(["start", "a", "b", "c", "d"].map((id) => places[id].x / CARD.across), [0, 1, 2, 3, 2]);
  const moved = move(drawing, { a: { x: 1.6, y: 2.2 } });
  assert.deepEqual(moved.layout.a, { x: 2, y: 2 });
  assert.ok(worksLike(drawing, moved), "it still does the same");
  assert.ok(!worksLike(drawing, { ...drawing, wires: [] }));
  assert.ok(!worksLike(drawing, undefined));
});

test("paths are read and written the way the API has them", () => {
  for (const parts of [["payload", "t"], ["payload-1", "Soil temp"], ["a", 'say "x"'], ["a.b", "c"]]) assert.deepEqual(parsePath(pathOf(parts)), parts);
  assert.equal(pathOf(["list", 0, "t"]), "list[0].t");
  for (const odd of ["", ".a", "a..b", "a b", "a[", "[x]"]) assert.equal(parsePath(odd), undefined, odd);
  assert.equal(readAt({ a: [{ b: 5 }] }, "a[0].b"), 5);
  assert.equal(readAt({}, "constructor"), undefined);
  assert.equal(referenceIn(" {{ message.payload.t }} "), "message.payload.t");
  for (const text of ["{{ a }}{{ b }}", "at {{ a }}", "{{ a b }}", "", 5, null]) assert.equal(referenceIn(text), undefined);
  assert.deepEqual(fieldsIn({ payload: { t: 1, "Soil temp": null }, list: [1, 2, 3, 4, 5] }).map(({ path }) => path), ["payload.t", 'payload["Soil temp"]', "list[0]", "list[1]", "list[2]", "list[3]"]);
});

test("fields are offered under the names they have at that step", () => {
  const content = { payload: { t: 21, h: 60, old: 1 }, "payload-1": { t: 22 }, sent: 5 };
  const [drawing, , set, each, send] = draw(
    ["fields", { in: ["payload*"], rename: [{ from: "t", to: "temperature" }, { highlight: "x", to: "rain" }] }],
    ["set", { set: [{ field: "station.name", value: "{{ device.name }}" }, { field: "copy", value: "{{ message.sent }}" }], remove: ["payload.old"] }],
    ["each", { list: "{{ message.payload }}", keep: "whole" }],
    "send",
  );
  const samples = [{ device: "A", topic: "x", at: "", content }];
  assert.deepEqual(contentAt(drawing, set, content).payload, { temperature: 21, h: 60, old: 1, rain: undefined });
  const later = contentAt(drawing, each, content);
  assert.deepEqual([later.copy, Object.keys(later.payload), "name" in later.station], [5, ["temperature", "h", "rain"], true]);
  assert.deepEqual(fieldsAt(drawing, send, samples), [{ path: "key", value: "temperature" }, { path: "value", value: 21 }]);
  assert.deepEqual(foundBefore(drawing, send), [{ name: "whole", kind: "each" }]);
  assert.deepEqual(foundBefore(drawing, each), []);
  // Each collected message had its own, so a list of them has none.
  const [collected, , , last] = draw(["remember", { as: "last" }], ["collect", {}], ["send", {}]);
  assert.deepEqual(foundBefore(collected, last), []);
  assert.deepEqual(usualPlaces(samples), ["payload*"]);
});

test("behind a step that sends, the fields are those of the last answer", () => {
  const [drawing, send, set, last] = draw(["send", {}], ["set", { set: [{ field: "from", value: "us" }] }], "send");
  const samples = [{ device: "A", topic: "x", at: "", content: { t: 1 } }];
  const at = (id, answers) => fieldsAt(drawing, id, samples, answers).map(({ path }) => path);
  assert.deepEqual([at(send), at(set)], [["t"], []], "nobody knows it yet");
  assert.deepEqual(at(last, { [send]: { station: 4, temperature: 21 } }), ["station", "temperature", "from"]);
  assert.deepEqual(at(set, { [send]: undefined }), ["t"], "one that says nothing");
});

test("only messages that the flow gets are used as an example", () => {
  const latest = [["Hy/Post/Black/a", "2026-01-01"], ["Hy/Post/Heartbeat/b", "2026-01-03"], ["Hy/Post/Air/c", "2026-01-02"]].map(([topic, receivedAt], i) => ({ device: { name: `D${i}` }, message: { topic, receivedAt, content: { payload: {} } } }));
  const names = (topics) => samplesFrom([...latest, { device: {}, message: null }], topics).map(({ device }) => device);
  assert.deepEqual(names([]), ["D2", "D0"]);
  assert.deepEqual(names(["Hy/Post/Heartbeat/+"]), ["D1"]);
  assert.deepEqual(["Hy/#", "Hy/+/Black/+", "+/#"].map((pattern) => topicFits(pattern, "Hy/Post/Black/a")), [true, true, true]);
  assert.deepEqual(["Hy/+", "Hy/Post/Black", "Hy/Post/Black/a/+", ""].map((pattern) => topicFits(pattern, "Hy/Post/Black/a")), [false, false, false, false]);
});

test("a body is JSON when it is JSON, also with values that have no quotes", () => {
  assert.deepEqual(bodyFrom('{ "t": {{ message.payload.t }}, "at": "in {{ device.name }}", "b": {"c": 1} }'), { value: { t: "{{ message.payload.t }}", at: "in {{ device.name }}", b: { c: 1 } }, odd: false });
  assert.deepEqual(bodyFrom("{{ message }}"), { value: "{{ message }}", odd: false });
  assert.deepEqual(bodyFrom("Level {{ message.l }}"), { value: "Level {{ message.l }}", odd: false });
  assert.deepEqual(bodyFrom('{ "t": '), { value: '{ "t": ', odd: true });
  assert.deepEqual(bodyFrom('{ "a": "say \\"{{ device.name }}\\"" }').value, { a: 'say "{{ device.name }}"' });
  const body = { z: 1, a: [1, "x"] };
  assert.deepEqual(bodyFrom(bodyText(body)).value, body);
});

test("times are shown in the unit that fits", () => {
  assert.deepEqual([90, 5400, 7200, 0.5, undefined].map((s) => Object.values(inUnit(s))), [[90, "seconds"], [90, "minutes"], [2, "hours"], [0.5, "seconds"], [null, "seconds"]]);
});

test("a connection form follows from the description of its service", () => {
  const url = "https://shop.example.com/api/{{ step.path }}";
  const fixed = { name: "fixed", title: "Fixed", actions: [{ name: "a", title: "A", request: { method: "POST", url } }, { name: "b", title: "B", uses: ["ask"] }] };
  const usual = { name: "usual", title: "Usual", fields: [{ key: "address", kind: "address", default: "https://usual.test" }], actions: [{ name: "a", title: "A" }] };
  assert.deepEqual([hostOf(usual, { values: {} }), hostOf(usual, { values: { address: "https://own.test" } })], ["https://usual.test", "https://own.test"]);
  assert.deepEqual([{ request: {} }, { publish: {} }, undefined].map(answersOn), [true, false, false]);
  const open = { name: "open", title: "Open", fields: [{ key: "address", kind: "address" }], signIn: [{ kind: "none" }, { kind: "basic" }, { kind: "headers" }], actions: [{ name: "a", title: "A", uses: ["send", "ask"] }] };
  assert.deepEqual([actionsFor(fixed, "send"), actionsFor(fixed, "ask"), actionsFor(open, "ask")].map((all) => all.map(({ name }) => name)), [["a"], ["b"], ["a"]]);
  assert.deepEqual(actionsFor(undefined, "send"), []);
  assert.equal(hostOf(fixed, { values: {} }), "https://shop.example.com");
  assert.equal(hostOf(open, { values: { address: "https://example.com/x" } }), "https://example.com/x");
  assert.equal(hostOf(undefined, { values: {} }), "", "its service is gone");
  assert.deepEqual(signInsOf(fixed), [{ kind: "none" }]);
  assert.deepEqual(signInsOf(open).map((one) => signInFields(one)?.map(({ key }) => key)), [[], ["user", "password"], undefined], "people name headers themselves");
});
