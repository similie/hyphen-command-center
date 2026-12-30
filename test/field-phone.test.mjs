// What the phone app keeps, where it talks to, and what it offers to change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Vault } from "../phone/src/vault.ts";
import { isAwayTooLong } from "../phone/src/away.ts";
import { Pass, phoneName } from "../phone/src/pass.ts";
import { readAddress } from "../src/lib/field/address.ts";
import { functionsOf, isRefused, nameInWords } from "../src/lib/field/functions.ts";

const DAY = 24 * 3600e3;
const NOW = Date.UTC(2027, 0, 1);
const memory = () => {
  const kept = new Map();
  return { kept, get: async (name) => kept.get(name) ?? null, set: async (name, value) => void kept.set(name, value), remove: async (name) => kept.delete(name), clear: async () => kept.clear() };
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

/** A Command Center with one phone. `lost` answers never arrive. */
const center = () => {
  const said = { keys: 0, used: "", given: [], asked: [], lost: 0, status: 0 };
  const next = () => `key ${++said.keys}`;
  const ask = async (path, { body }) => {
    said.asked.push(path.split("/").at(-1));
    await new Promise((r) => setTimeout(r, 5));
    if (said.status) return { status: said.status, data: { message: "Try again" } };
    if (path.endsWith("/phones")) {
      said.given = [next()];
      return { status: 200, data: { key: said.given[0] } };
    }
    if (body.key !== said.used && !said.given.includes(body.key)) return { status: 401 };
    if (body.key !== said.used) [said.used, said.given] = [body.key, []];
    said.given.push(next());
    if (said.lost-- > 0) return { status: 0 };
    return { status: 200, data: { key: said.given.at(-1) } };
  };
  return { said, ask };
};

test("a phone signs in again by itself, also when answers get lost", async () => {
  const safe = memory();
  const { said, ask } = center();
  const pass = new Pass(safe, ask);
  assert.equal(await pass.renew(), 401, "nobody signed in yet");
  assert.deepEqual(said.asked, [], "so it doesn't ask");
  assert.equal(await pass.get("iPhone"), true);
  assert.equal(await pass.read(), "key 1");

  // Everything on the first screen finds out at the same moment.
  assert.deepEqual(await Promise.all([pass.renew(), pass.renew(), pass.renew()]), [200, 200, 200]);
  assert.deepEqual(said.asked, ["phones", "renew"]);
  assert.equal(await pass.read(), "key 2");

  said.lost = 2;
  assert.deepEqual([await pass.renew(), await pass.renew()], [0, 0]);
  assert.equal(await pass.read(), "key 2", "it keeps what it has");
  assert.equal(await pass.renew(), 200);
  assert.equal(await pass.renew(), 200);

  // The secure storage of an iPhone can't be written while it is locked.
  const { set } = safe;
  safe.set = async () => { throw new Error("locked"); };
  assert.equal(await pass.renew(), 200);
  safe.set = set;
  assert.equal(await pass.renew(), 200);
});

test("only a no takes the key away", async () => {
  const safe = memory();
  const { said, ask } = center();
  const pass = new Pass(safe, ask);
  await pass.get("iPhone");
  for (const status of [500, 503, 404, 403, 429]) {
    said.status = status;
    assert.equal(await pass.renew(), status);
    assert.equal(await pass.read(), "key 1", String(status));
  }
  said.status = 200;
  assert.equal(await pass.renew(), 0, "somebody else answered");
  assert.equal(await pass.read(), "key 1");
  said.status = 401;
  assert.equal(await pass.renew(), 401);
  assert.equal(await pass.read(), null);

  // A Command Center from before this has no phones. Then it is an hour, as it was.
  said.status = 404;
  assert.equal(await pass.get("iPhone"), false);
  assert.equal(await pass.read(), null);
});

test("forgetting the devices keeps how the phone signs in", async () => {
  const safe = memory();
  const pass = new Pass(safe, center().ask);
  const vault = new Vault(safe);
  await pass.get("iPhone");
  await vault.write([{ device: "a", key: "AAA" }], NOW);
  await vault.wipe();
  assert.deepEqual([...safe.kept.keys()], ["pass"]);
  await vault.write([{ device: "a", key: "AAA" }], NOW);
  await pass.forget();
  assert.deepEqual([...safe.kept.keys()], ["pairing"]);
});

test("people recognise their phone in the list", () => {
  const names = {
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148": "iPhone",
    "Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) AppleWebKit/605.1.15": "iPad",
    "Mozilla/5.0 (Linux; Android 16; Pixel 9 Build/BP2A.250605.031; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0 Mobile Safari/537.36": "Pixel 9",
    "Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36": "SM-A546B",
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36": "Android",
    "something else": "Phone",
  };
  for (const [agent, name] of Object.entries(names)) assert.equal(phoneName(agent), name);
});

test("the app asks again after five minutes away", () => {
  const minute = 60_000;
  assert.equal(isAwayTooLong(undefined, NOW), false, "it never left");
  assert.equal(isAwayTooLong(NOW, NOW + 4 * minute), false);
  assert.equal(isAwayTooLong(NOW, NOW + 5 * minute), true);
  assert.equal(isAwayTooLong(NOW, NOW - minute), true, "somebody changed the clock");
});
