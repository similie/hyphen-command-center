// What the phone app keeps, where it talks to, and what it offers to change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Vault } from "../phone/src/vault.ts";
import { readAddress } from "../src/lib/field/address.ts";
import { functionsOf, isRefused, nameInWords } from "../src/lib/field/functions.ts";

const DAY = 24 * 3600e3;
const NOW = Date.UTC(2027, 0, 1);
const memory = () => {
  const kept = new Map();
  return { kept, get: async (name) => kept.get(name) ?? null, set: async (name, value) => void kept.set(name, value), clear: async () => kept.clear() };
};

test("the keys stay for a month without contact, and then they are gone from the phone", async () => {
  const safe = memory();
  const vault = new Vault(safe);
  assert.equal(await vault.read(NOW), undefined);
  await vault.write([{ device: "a", key: "AAA" }, { device: "b", key: "BBB" }], NOW);
  assert.deepEqual((await vault.read(NOW + 29 * DAY)).keys, { a: "AAA", b: "BBB" });
  // The clock goes back a month. It has already seen a later day.
  assert.ok(await vault.read(NOW));
  assert.equal(JSON.parse(safe.kept.get("pairing")).seen, NOW + 29 * DAY);
  assert.equal(await vault.read(NOW + 31 * DAY), undefined);
  assert.equal(safe.kept.size, 0, "really gone");
  assert.equal(await vault.read(NOW), undefined);

  // A device that was removed doesn't keep its key.
  await vault.write([{ device: "a", key: "AAA" }, { device: "b", key: "BBB" }], NOW);
  await vault.write([{ device: "b", key: "BBB" }], NOW + DAY);
  assert.deepEqual((await vault.read(NOW + DAY)).keys, { b: "BBB" });
  await vault.wipe();
  assert.equal(safe.kept.size, 0);
  for (const broken of ["{broken", '"{}"', "{}", "null", '{"keys":{"a":"AAA"}}']) {
    safe.kept.set("pairing", broken);
    assert.equal(await vault.read(NOW), undefined, broken);
    assert.equal(safe.kept.size, 0, "keys without a date would never go");
  }
});

test("passwords and keys only go to a secure address", () => {
  const fine = { "hyphen.example.org": "https://hyphen.example.org", " https://Hyphen.example.org/dashboard?x=1 ": "https://hyphen.example.org", "hyphen.example.org:8443": "https://hyphen.example.org:8443" };
  for (const [typed, address] of Object.entries(fine)) assert.equal(readAddress(typed), address, typed);
  for (const typed of ["", "   ", "hyphen", "two words.org", "http://hyphen.example.org", "ftp://hyphen.example.org", "https://ana:secret@hyphen.example.org", "javascript:alert(1)", "localhost:5180", "http://127.0.0.1:5180"])
    assert.equal(readAddress(typed), undefined, typed);
  // To build the app with, and never in one that people get.
  assert.equal(readAddress("localhost:5180", true), "http://localhost:5180");
  assert.equal(readAddress("http://127.0.0.1:5180", true), "http://127.0.0.1:5180");
  assert.equal(readAddress("http://hyphen.example.org", true), undefined);
});

test("only described functions are offered, as they are for this profile", () => {
  const about = (name, more = {}) => ({ type: "Function", name, profile: null, description: name, input: { kind: "none" }, refusals: [], listed: true, ...more });
  const commands = [about("setInterval"), about("setInterval", { profile: "p1", description: "for p1" }), about("addDevice", { listed: false }), about("aaa", { confirm: "Sure?" }), about("level*"), about("reboot", { type: "Variable" })];
  const { offered, unknown } = functionsOf({ functions: ["aaa", "setInterval", "levelA", "addDevice", "reboot", "secretThing", "levelA"] }, commands, "p1");
  assert.deepEqual(offered.map(({ name, about: { description } }) => [name, description]), [["levelA", "level*"], ["setInterval", "for p1"], ["aaa", "aaa"]]);
  assert.equal(unknown, 2);
  assert.deepEqual(functionsOf(undefined, commands), { offered: [], unknown: 0 }, "older firmware");
});

test("an answer means the same here as in Command Center", () => {
  const about = { input: { kind: "number", min: 1, max: 15 }, refusals: [{ answer: "0", reason: "It takes 1 to 15" }, { answer: "-1" }] };
  assert.equal(isRefused(about, "5", 1), undefined);
  assert.deepEqual(isRefused(about, "99", 0), { reason: "It takes 1 to 15" });
  assert.deepEqual(isRefused(about, "5", -1), { reason: undefined });
  assert.equal(isRefused({ ...about, input: { kind: "number", min: -5 } }, "-1", "-1"), undefined, "it repeats what it was given");
  const choice = { input: { kind: "choice", choices: [{ value: "0", label: "Off" }] }, refusals: [{ answer: "0" }, { answer: "1.5" }] };
  assert.equal(isRefused(choice, "0", 0), undefined);
  assert.ok(isRefused(choice, "7", 0));
  assert.ok(isRefused({ ...choice, input: { kind: "number", whole: true } }, "1.5", "1.5"));
});

test("the name of a function reads as words, whoever made the device", () => {
  const names = { setBatterySleepThreshold: "Set battery sleep threshold", reboot: "Reboot", setAPN: "Set APN", readGPSNow: "Read GPS now", valve_open: "Valve open", "pump-2": "Pump 2", relay2On: "Relay2 on", öffneTür: "Öffne tür", _: "_" };
  for (const [name, words] of Object.entries(names)) assert.equal(nameInWords(name), words);
});
