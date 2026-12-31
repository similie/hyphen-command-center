import { test } from "node:test";
import assert from "node:assert/strict";
import { addressIn, inHex, objectOf, rowsOf, settingsOf, twiceIn, withSettings } from "../src/lib/profiles.ts";

const schema = { apn: "string", mqtt_port: "number", roaming: "boolean" };
const defaults = { apn: "internet", mqtt_port: 8883, roaming: false, extra: { a: 1 } };

test("saving the settings of a profile without a change changes nothing", () => {
  const rows = settingsOf(schema, defaults);
  assert.deepEqual(rows.map(({ key, kind, text }) => [key, kind, text]), [
    ["apn", "string", "internet"], ["mqtt_port", "number", "8883"], ["roaming", "boolean", "false"],
    // It has a default but isn't asked for. It must not disappear.
    ["extra", "", '{"a":1}'],
  ]);
  assert.deepEqual(withSettings(rows), { configSchema: schema, defConfigSchema: defaults });
});

test("a changed default keeps the kind of its setting", () => {
  const rows = settingsOf(schema, defaults);
  rows[0].text = "8883";
  rows[1].text = "1883";
  rows[2].text = "true";
  rows.push({ key: " topic ", kind: "string", text: "Hy" }, { key: "pin", kind: "string", text: "" }, { key: "", kind: "string", text: "x" });
  const { configSchema, defConfigSchema } = withSettings(rows);
  assert.deepEqual(configSchema, { ...schema, topic: "string", pin: "string" });
  assert.deepEqual(defConfigSchema, { apn: "8883", mqtt_port: 1883, roaming: true, extra: { a: 1 }, topic: "Hy" });
});

test("a setting that becomes a password keeps its default as it was typed", () => {
  const rows = settingsOf({ pass: "string", pin: "number" }, { pass: "12345678", pin: 1234 });
  for (const row of rows) row.kind = "password";
  assert.deepEqual(withSettings(rows), {
    configSchema: { pass: "password", pin: "password" },
    defConfigSchema: { pass: "12345678", pin: "1234" },
  });
});

test("an empty default that was saved stays, a cleared one goes", () => {
  const rows = settingsOf({ pass: "string", apn: "string", port: "number" }, { pass: "", apn: "x", port: null });
  rows[1].text = "";
  assert.deepEqual(withSettings(rows).defConfigSchema, { pass: "", port: null });
});

test("addresses in flash are written in hex", () => {
  assert.equal(inHex(65536), "0x10000");
  assert.equal(addressIn("0x10000"), 65536);
  assert.equal(addressIn(" 10000 "), 65536);
  for (const wrong of ["", "0x", "12g", "-1", "0x1ffffffff"]) assert.equal(addressIn(wrong), undefined, wrong);
});

test("pairs keep what they were, and a name counts once", () => {
  const values = { t: "temperature", n: 5, deep: { a: 1 } };
  const rows = rowsOf(values);
  assert.deepEqual(objectOf(rows), values);
  rows[0].text = "temp";
  assert.deepEqual(objectOf([...rows, { key: "", text: "" }]), { t: "temp", n: 5, deep: { a: 1 } });
  assert.deepEqual(twiceIn([{ key: "a" }, { key: "b" }, { key: " a" }, { key: "" }, { key: "" }]), [2]);
});
