// What the values in a message mean, and how that is shown. Nothing here knows any hardware.
import assert from "node:assert/strict";
import { test } from "node:test";
import { choicesFrom, formatNumber, mainReading, parametersIn, pickedFirst, plainName, readNoReading, readingsOf, typedNoReading, valuesIn, withUnit, withoutMeaning } from "../src/lib/highlights.ts";
import { distance, middle, neighbours } from "../src/lib/places.ts";
import { offsetIn, timeIn, timeZones, zoneFor } from "../src/lib/time-zones.ts";

let count = 0;
const highlight = (name, sources, rest = {}) => ({ id: name, name, unit: "", decimals: 1, show: "line", position: count++, sources, ...rest });
const device = (profile, sensors = [], settings = []) => ({ device: { profile }, sensors: sensors.map(([key, sensor]) => ({ key, sensor })), settings });
const shown = (readings) => readings.map(({ label, value, state }) => [label, value, state]);
const HYPHEN = { noReading: [-9999] };

test("one highlight reads a different parameter from each device profile", () => {
  const temperature = highlight("Temperature", [{ profile: "elemental-4", key: "t" }, { profile: "elemental-3", key: "temp" }]);
  const content = { payload: { t: 21.5, temp: 99 } };
  assert.deepEqual(shown(readingsOf(device("elemental-4"), [temperature], content)), [["Temperature", 21.5, "ok"]]);
  assert.deepEqual(shown(readingsOf(device("elemental-3"), [temperature], content)), [["Temperature", 99, "ok"]]);
});

test("nothing is highlighted until somebody says what it means", () => {
  const content = { payload: { t: 21, temperature: 21, h: 0.6 } };
  assert.deepEqual(readingsOf(device("p"), [], content), []);
  assert.deepEqual(readingsOf(device("p"), [highlight("Temperature", [])], content), []);
  assert.deepEqual(readingsOf(device("other"), [highlight("Temperature", [{ profile: "p", key: "t" }])], content), []);
  assert.deepEqual(readingsOf(device(undefined), [highlight("Temperature", [{ sensor: "s", key: "t" }])], content), []);
});

test("messages from other hardware work, whatever their shape", () => {
  const content = { station: "A", readings: { air: { temp: "21.4", ok: true } }, list: [{ v: 3 }] };
  assert.deepEqual(parametersIn(content), ["readings.air.temp", "list.0.v"]);
  assert.deepEqual(shown(readingsOf(device("p"), [highlight("Air", [{ profile: "p", key: "readings.air.temp" }])], content)), [["Air", 21.4, "ok"]]);
  for (const odd of [null, undefined, 5, "text", [], [1]]) assert.deepEqual([...valuesIn(odd)], []);
});

test("every group in a message is read, and only the groups when there are any", () => {
  const content = { device: "x", target: 3, date: "2027-01-01", payload: { a: 1 }, "payload-1": { b: 2 }, "payload-2": { c: null } };
  assert.deepEqual(parametersIn(content), ["a", "b", "c"]);
});

test("a value that means no reading is never converted", () => {
  const read = (raw, source) => readingsOf(device("p"), [highlight("Level", [{ profile: "p", key: "d", scale: -0.01, offset: 5, ...source }])], { payload: { d: raw } })[0];
  for (const raw of [-9999, "-9999", -9999.0]) assert.deepEqual([read(raw, HYPHEN).state, read(raw, HYPHEN).value], ["none", null]);
  assert.equal(read(-999, { noReading: [-999, "n/a"] }).state, "none");
  assert.equal(read("n/a", { noReading: [-999, "n/a"] }).state, "none");
  for (const raw of [null, "", "abc", NaN, {}]) assert.notEqual(read(raw, {}).state, "ok", String(raw));
  // It is only special where somebody said so.
  assert.equal(read(-9999, {}).value.toFixed(2), "104.99");
  assert.deepEqual([read(150, HYPHEN).state, read(150, HYPHEN).value], ["ok", 3.5]);
  assert.equal(readingsOf(device("p"), [highlight("Level", [{ profile: "p", key: "d" }])], { payload: {} })[0].state, "missing");
});

test("several of the same sensor on one device stay apart", () => {
  const soil = highlight("Soil moisture", [{ sensor: "soil", key: "vwc" }]);
  const two = device("p", [["soil_moisture:0", "soil"], ["soil_moisture:1", "soil"]], [{ key: "soil_moisture:0", nickname: "10 cm deep", overrides: {} }]);
  assert.deepEqual(shown(readingsOf(two, [soil], { payload: { vwc_0: 31, vwc_1: 24 } })), [["Soil moisture, 10 cm deep", 31, "ok"], ["Soil moisture, 1", 24, "ok"]]);
  // HyphenOS adds the number for a single one too.
  assert.deepEqual(shown(readingsOf(device("p", [["soil_moisture:0", "soil"]]), [soil], { payload: { vwc_0: 31 } })), [["Soil moisture", 31, "ok"]]);
  assert.deepEqual(shown(readingsOf(device("p", [["soil_moisture", "soil"]]), [soil], { payload: { vwc: 31 } })), [["Soil moisture", 31, "ok"]]);
  // The second one must not show what the first one sent.
  assert.deepEqual(readingsOf(two, [soil], { payload: { vwc_0: 31 } }).map((r) => r.state), ["ok", "missing"]);
});

test("two sensors that send the same name are not shown as if they were known apart", () => {
  const level = highlight("Level", [{ sensor: "sonic", key: "dist" }]);
  const one = device("p", [["sonic_sensor:35", "sonic"]]);
  const two = device("p", [["sonic_sensor:35", "sonic"], ["sonic_sensor:36", "sonic"]]);
  assert.deepEqual(shown(readingsOf(one, [level], { payload: { dist_0: 120 } })), [["Level", 120, "ok"]]);
  assert.deepEqual(readingsOf(two, [level], { payload: { dist_0: 120 } }).map((r) => [r.state, r.value]), [["shared", null], ["shared", null]]);
});

test("a sensor says more than the profile about the same value", () => {
  const t = highlight("Temperature", [{ profile: "p", key: "t" }, { sensor: "atmos", key: "t", label: "Air" }]);
  assert.deepEqual(shown(readingsOf(device("p", [["all_weather:0", "atmos"]]), [t], { payload: { t: 20 } })), [["Air", 20, "ok"]]);
  assert.deepEqual(shown(readingsOf(device("p"), [t], { payload: { t: 20 } })), [["Temperature", 20, "ok"]]);
});

test("a device can show a value in its own way", () => {
  const level = highlight("Level", [{ sensor: "sonic", key: "dist", scale: -0.01, offset: 5 }, { profile: "p", key: "tilt" }]);
  const setting = (key, overrides) => ({ key, nickname: null, overrides });
  const content = { payload: { dist_0: 100, tilt: 2 } };
  const mine = device("p", [["sonic_sensor:35", "sonic"]], [setting("sonic_sensor:35", { dist: { offset: 5.13, show: "bar" } }), setting("*", { tilt: { show: "hidden" } })]);
  const readings = readingsOf(mine, [level], content);
  assert.equal(readings.length, 1);
  assert.deepEqual([readings[0].show, readings[0].value.toFixed(2), readings[0].raw], ["bar", "4.13", 100]);
});

test("the first highlight in the list is the main reading, if the device sent it", () => {
  const [a, b] = [highlight("A", [{ profile: "p", key: "a" }], { position: 2 }), highlight("B", [{ profile: "p", key: "b" }], { position: 1 })];
  assert.equal(mainReading(readingsOf(device("p"), [a, b], { payload: { a: 1, b: 2 } })).label, "B");
  assert.equal(mainReading(readingsOf(device("p"), [a, b], { payload: { a: 1 } })).label, "A");
  assert.equal(mainReading([]), undefined);
  const both = readingsOf(device("p"), [a, b], { payload: { a: 1, b: 2 } });
  assert.equal(mainReading(both, both.at(-1).id).id, both.at(-1).id, "the one somebody picked");
  assert.equal(mainReading(both, "gone").label, "B", "it was removed since");
});

test("what arrives without a meaning can be found", () => {
  const t = highlight("Temperature", [{ sensor: "atmos", key: "t" }]);
  const content = { payload: { t: 20, wd: 180, vwc_1: 30, note: "x" } };
  assert.deepEqual(withoutMeaning(content, readingsOf(device("p", [["all_weather:0", "atmos"]]), [t], content)), ["wd", "vwc_1"]);
  assert.equal(plainName("vwc_1", ["soil_moisture:1"]), "vwc");
  assert.equal(plainName("dist_0", ["sonic_sensor:35"]), "dist");
  assert.equal(plainName("pm_10", ["dust"]), "pm_10");
});

test("a parameter is picked from what the devices really send", () => {
  const sent = (name, sensors, payload) => ({ ...device("p", sensors), device: { name, profile: "p" }, message: payload && { content: { payload } } });
  const found = [sent("A", [["soil_moisture:0", "soil"], ["soil_moisture:1", "soil"]], { vwc_0: 31, vwc_1: 24, note: "x" }), sent("B", [], { t: 20 }), sent("C", [], null)];
  assert.deepEqual(choicesFrom(found, "soil").map((c) => [c.key, c.sample, c.device]), [["t", 20, "B"], ["vwc", 31, "A"]]);
  assert.deepEqual(choicesFrom(found).map((c) => c.key), ["t", "vwc_0", "vwc_1"]);
});

test("what means no reading can be typed as numbers and words", () => {
  assert.deepEqual(readNoReading(" -9999, n/a ,, 1e3"), [-9999, "n/a", 1000]);
  assert.equal(typedNoReading([-9999, "n/a"]), "-9999, n/a");
  assert.deepEqual(readNoReading(typedNoReading()), []);
});

test("numbers and units", () => {
  assert.equal(withUnit(formatNumber(21.44, { decimals: 1 }, "en"), "°C"), "21.4 °C");
  assert.equal(withUnit(formatNumber(1234.5, { decimals: 1 }, "de"), "kWh"), "1.234,5 kWh");
  assert.equal(withUnit(formatNumber(64, { decimals: 0 }, "en"), "%"), "64%");
  assert.equal(withUnit("3", ""), "3");
});

test("distances work around the whole globe", () => {
  const at = (lat, lng) => ({ lat, lng });
  assert.ok(Math.abs(distance(at(48.8566, 2.3522), at(51.5074, -0.1278)) - 344) < 3);
  assert.ok(distance(at(-17, 179.9), at(-17, -179.9)) < 25, "across the 180° line");
  const fiji = middle([at(-17, 179), at(-17, -179)]);
  assert.ok(Math.abs(Math.abs(fiji.lng) - 180) < 0.01, JSON.stringify(fiji));
  assert.equal(middle([{ lat: null, lng: null }]), undefined);
});

test("devices without a site are put with their neighbours", () => {
  const d = (name, lat, lng) => ({ name, lat, lng });
  const site = { site: { name: "Taveuni" }, devices: [d("x", -16.9, 179.95)] };
  const found = neighbours([d("a", -17, 179.9), d("far", 60, 10), d("b", -17, -179.9), d("nowhere", null, null)], [site]);
  assert.deepEqual(found.map((g) => g.devices.map((x) => x.name).sort()), [["a", "b"], ["far"], ["nowhere"]]);
  assert.equal(found[0].near.site.name, "Taveuni");
  assert.ok(found[0].span < 25 && found[0].near.km < 25);
  assert.equal(found[2].near, undefined);
});

test("every time zone can be chosen, with the offsets that are not whole hours", () => {
  const all = timeZones("Asia/Kathmandu").flatMap((r) => r.zones.map((z) => z.zone));
  for (const zone of ["UTC", "Asia/Kathmandu", "Pacific/Chatham", "America/St_Johns", "Africa/Lagos"]) assert.ok(all.includes(zone), zone);
  assert.equal(new Set(all).size, all.length);
  const at = Date.UTC(2027, 0, 1, 12);
  assert.equal(offsetIn("Asia/Kathmandu", at), "GMT+5:45");
  assert.equal(timeIn("Asia/Kathmandu", at, "en"), "17:45");
});

test("the reading somebody picked comes first, the others keep their order", () => {
  const all = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const ids = (picked) => pickedFirst(all, picked).map(({ id }) => id).join("");
  assert.equal(ids("c"), "cab");
  assert.equal(ids(undefined), "abc");
  assert.equal(ids("gone"), "abc");
});

test("the same moment in Bali, Paris and Oklahoma, in winter and in summer", () => {
  const winter = Date.UTC(2027, 0, 15, 23, 30);
  const summer = Date.UTC(2027, 6, 15, 23, 30);
  const seen = (zone) => [winter, summer].map((at) => `${timeIn(zone, at, "en")} ${offsetIn(zone, at)}`);
  assert.deepEqual(seen("Asia/Makassar"), ["07:30 GMT+8", "07:30 GMT+8"]);
  assert.deepEqual(seen("Europe/Paris"), ["00:30 GMT+1", "01:30 GMT+2"]);
  assert.deepEqual(seen("America/Chicago"), ["17:30 GMT-6", "18:30 GMT-5"]);
  assert.equal(zoneFor("America/Chicago", "utc"), "UTC");
  assert.equal(zoneFor("America/Chicago", null), "America/Chicago", "at the site, unless somebody chose otherwise");
});
