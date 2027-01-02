import assert from "node:assert/strict";
import { test } from "node:test";
import {
  asked,
  changesOf,
  fromBuild,
  isPassword,
  isTyped,
  longer,
  reported,
} from "../src/lib/flashing.ts";
import { nameInWords } from "../src/lib/field/functions.ts";

const profile = {
  configSchema: {
    apn: "string",
    connection_type: "number",
    ble: "boolean",
    servers: "array",
    note: "string",
  },
  defConfigSchema: {
    apn: "internet",
    connection_type: 1,
    ble: true,
    servers: ["a", "b"],
    leftover: "not asked",
  },
};

test("a build is asked what the profile says, with its own values filled in", () => {
  const rows = asked(profile);
  assert.deepEqual(
    rows.map(({ key, text }) => [key, text]),
    [
      ["apn", "internet"],
      ["connection_type", "1"],
      ["ble", "true"],
      ["servers", '["a","b"]'],
      ["note", ""],
    ],
  );
  assert.deepEqual(rows.filter((row) => !isTyped(row)).map(({ key }) => key), [
    "servers",
  ]);
  assert.deepEqual(asked({}), []);
});

test("only what somebody changed goes to the build, as the kind the profile says", () => {
  const rows = asked(profile);
  const type = (key, text) => (rows.find((row) => row.key === key).text = text);
  assert.deepEqual(changesOf(rows), {});
  type("apn", "telkomcel");
  type("connection_type", "3");
  type("ble", "false");
  type("note", "12");
  assert.deepEqual(changesOf(rows), {
    apn: "telkomcel",
    connection_type: 3,
    ble: false,
    note: "12",
  });
  type("apn", "");
  assert.equal(changesOf(rows).apn, "", "a text can be left empty on purpose");
  type("apn", "internet");
  assert.equal("apn" in changesOf(rows), false, "typing the same again changes nothing");
});

test("what was kept for a device is filled in instead of the value of the profile", () => {
  const about = { by: "Ana", at: "2026-12-31T00:00:00Z" };
  const rows = asked(profile, [
    { key: "apn", value: "telkomcel", ...about },
    { key: "ble", value: false, ...about },
    { key: "note", value: "", ...about },
    { key: "leftover", value: "x", ...about },
  ]);
  assert.deepEqual(
    rows.map(({ key, text, own }) => [key, text, own?.by]),
    [
      ["apn", "telkomcel", "Ana"],
      ["connection_type", "1", undefined],
      ["ble", "false", "Ana"],
      ["servers", '["a","b"]', undefined],
      ["note", "", "Ana"],
    ],
  );
  assert.deepEqual(changesOf(rows), {});
  rows[0].text = "internet";
  assert.deepEqual(changesOf(rows), { apn: "internet" }, "also when it is what the profile says");
});

test("a saved password is never filled in, and only another one is sent", () => {
  const wifi = {
    configSchema: { wifi_pass: "password", sim_pin: "password", port: "number" },
    defConfigSchema: { wifi_pass: "of the profile", port: 8883 },
  };
  const about = { by: "Ana", at: "2026-12-31T00:00:00Z" };
  const rows = asked(wifi, [
    { key: "wifi_pass", secret: true, ...about },
    { key: "port", unreadable: true, ...about },
  ]);
  assert.deepEqual(rows.map(({ text }) => text), ["", "", ""], "not with what the profile says either");
  assert.deepEqual(rows.map(isPassword), [true, true, false]);
  assert.deepEqual(changesOf(rows), {});
  rows[0].text = "12345678";
  assert.deepEqual(changesOf(rows), { wifi_pass: "12345678" }, "digits stay a text");
  // One that was saved as a password stays one, whatever the profile says later.
  const [later] = asked({ configSchema: { wifi_pass: "string" } }, [{ key: "wifi_pass", secret: true, ...about }]);
  assert.equal(isPassword(later), true);
});

test("settings read as words, with abbreviations as people know them", () => {
  assert.deepEqual(
    ["apn", "sim_pin", "wifi_ssid", "MQTT_ENDPOINT", "connectionType", "pinned"].map(nameInWords),
    ["APN", "SIM PIN", "WiFi SSID", "MQTT ENDPOINT", "Connection type", "Pinned"],
  );
});

test("the build's log is read without its wrapping, and its id is found", () => {
  assert.deepEqual(fromBuild("data: Compiling src/main.cpp\n\ndata: Linking\n\n"), {
    text: "Compiling src/main.cpp\nLinking",
    build: undefined,
  });
  const id = "0b1a7a52-6a7a-4b71-9f0e-5a4d3c2b1a00";
  assert.deepEqual(fromBuild(`data: Build complete\n\ndata: __BUILD_ID__:${id}\n\n`), {
    text: "Build complete",
    build: id,
  });
});

test("a log grows at the end, without colours, and forgets its oldest lines", () => {
  assert.equal(longer("a\n", "\u001b[32mgreen\u001b[0m\r\nnext"), "a\ngreen\nnext");
  const long = longer("first\n".repeat(20_000), "last\n");
  assert.ok(long.length <= 60_000);
  assert.ok(long.startsWith("first\n") && long.endsWith("first\nlast\n"));
});

test("what a device says about an update is understood", () => {
  assert.deepEqual(reported('{"status":"started"}'), { status: "started" });
  assert.deepEqual(reported('{"status":"progress", "progress":42.4}'), {
    status: "progress",
    percent: 42,
  });
  assert.deepEqual(reported('{"status":"failed","code":507,"error":"Insufficient Storage"}'), {
    status: "failed",
    reason: "Insufficient Storage",
    code: 507,
  });
  assert.deepEqual(reported('{"status":"failed"}'), { status: "failed" });
  assert.deepEqual(reported('{"status":"waiting", "progress":43,"error":"The server is busy"}'), {
    status: "waiting",
    percent: 43,
    reason: "The server is busy",
  });
  assert.deepEqual(reported('{"status":"waiting"}'), { status: "waiting", percent: 0 });
  assert.deepEqual(reported({ status: "complete", build: "x" }), { status: "complete" });
  assert.deepEqual(reported("nonsense"), { status: "other", text: "nonsense" });
});
