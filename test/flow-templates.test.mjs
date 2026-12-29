// A drawing to start from. It needs no running app.
import "./support/lib.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
const { drawingFrom, freeName, servicesIn } = await import("../src/lib/flows/templates.ts");
const { START, whyNoWire } = await import("../src/lib/flows/drawing.ts");

const step = (id, kind, settings = {}, title) => ({ id, kind, ...(title && { title }), settings });
const template = {
  format: 1,
  name: "two",
  title: "To two systems",
  document: {
    format: 1,
    start: { from: { kind: "everything" }, topics: ["Hy/Post/Black"] },
    steps: [
      step("names", "fields", { rename: [{ from: "t", to: "temperature" }] }, "Names"),
      step("limit", "ask", { connection: "rules", action: "read", as: "limit" }),
      step("one", "send", { connection: "parabl", action: "send-readings" }),
      step("two", "send", { connection: "parabl", action: "send-readings" }),
    ],
    wires: [[START, "names"], ["names", "limit"], ["limit", "one"], ["limit", "two"]].map(([from, to]) => ({ from, to })),
    layout: {},
  },
};

test("each service needs one connection, however many steps use it", () => {
  assert.deepEqual(servicesIn(template), ["rules", "parabl"]);
});

test("the drawing gets the connections and a place for every card", () => {
  const drawing = drawingFrom(template, { rules: "id-1", parabl: "id-2" });
  assert.deepEqual(drawing.steps.map(({ settings }) => settings.connection), [undefined, "id-1", "id-2", "id-2"]);
  assert.ok(!("connection" in drawing.steps[0].settings), "a step without one stays as it is");
  assert.deepEqual(Object.keys(drawing.layout).sort(), [START, "limit", "names", "one", "two"].sort());
  assert.deepEqual([drawing.start, drawing.wires, drawing.steps[0]], [template.document.start, template.document.wires, template.document.steps[0]]);
  assert.equal(whyNoWire(drawing, { from: "names", to: "two" }), undefined, "it can be drawn on");
  assert.equal(template.document.steps[2].settings.connection, "parabl", "the template is still there for the next one");
});

test("a second one gets a name of its own", () => {
  assert.equal(freeName("Parabl", []), "Parabl");
  assert.equal(freeName("Parabl", ["parabl", "Parabl 3"]), "Parabl 2");
  assert.equal(freeName("Parabl", ["Parabl", "PARABL 2"]), "Parabl 3");
});
