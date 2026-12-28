import { test } from "node:test";
import assert from "node:assert/strict";
import { PASSWORD, ROLE, createUser, del, findUser, get, patch, post, setConfig, sql } from "./support/app.mjs";
import { inUnits, UNITS } from "../src/lib/units.ts";
import { ownTimeZone, zoneFor } from "../src/lib/time-zones.ts";

await get("/signin");
await setConfig({ two_factor_auth: false });
const NEW = "a brand new password";
const save = (as, values) => patch("/api/v1/users/preferences", values, { as });
const rows = ({ uid }) => sql`select theme, times, units from user_config where user_id = ${uid}`;
const change = (as, body) => patch(`/api/v1/users/${as.uid}/reset-password`, body, { as });

test("everybody has a page about themselves", async () => {
  assert.equal((await get("/profile")).location, "/signin");
  for (const role of [ROLE.VISITOR, ROLE.MANAGER, ROLE.ADMIN]) assert.equal((await get("/profile", { as: await createUser({ role }) })).status, 200);
  assert.equal((await get("/password", { as: await createUser() })).location, "/profile", "nobody makes them choose a new one");
});

test("how someone sees things is kept for them, one thing at a time", async () => {
  const [user, other] = [await createUser(), await createUser()];
  assert.equal((await save(undefined, { times: "utc" })).status, 401);
  assert.deepEqual((await save(user, { times: "utc" })).json, { theme: null, times: "utc", units: null });
  assert.deepEqual((await save(user, { units: "us" })).json, { theme: null, times: "utc", units: "us" });
  assert.deepEqual((await save(user, { theme: "light" })).json, { theme: "light", times: "utc", units: "us" });
  assert.match((await get("/about", { as: user })).text, /times:"utc"/);
  assert.doesNotMatch((await get("/about", { as: other })).text, /times:"utc"/);
  assert.equal((await rows(other)).length, 0);

  for (const wrong of [{}, undefined, [], { times: "bali" }, { units: 1 }, { theme: null }, { user_id: other.uid }, { times: "utc", role: 5 }]) assert.equal((await save(user, wrong)).status, 400, JSON.stringify(wrong));
  assert.deepEqual([...(await rows(user))], [{ theme: "light", times: "utc", units: "us" }]);

  await Promise.all([save(other, { times: "mine" }), save(other, { units: "metric" }), save(other, { theme: "dark" })]);
  assert.deepEqual([...(await rows(other))], [{ theme: "dark", times: "mine", units: "metric" }], "three at once make one record");
});

test("someone who chose how they see things can still be removed", async () => {
  const [admin, user] = [await createUser({ role: ROLE.ADMIN }), await createUser({ role: ROLE.BLOCKED })];
  await sql`insert into user_config (user_id, theme) values (${user.uid}, 'light')`;
  const res = await del("/api/v1/users", { uid: user.uid }, { as: admin });
  assert.equal(res.status, 200, res.text);
  assert.equal(await findUser(user.uid), undefined);
  assert.equal((await rows(user)).length, 0);
});

test("a new password needs the current one, and the server checks it", async () => {
  const user = await createUser();
  for (const current of [undefined, "", "not this one", 5, {}]) {
    const res = await change(user, { password: NEW, current });
    assert.deepEqual([res.status, res.json.message], [400, "That isn't your current password"], String(current));
  }
  assert.equal((await findUser(user.uid)).password, user.password);
  assert.equal((await change(user, { password: NEW, current: PASSWORD })).status, 200);
  assert.equal((await post("/api/v1/users/login", { identifier: user.username, password: NEW })).status, 200);
});

test("guessing the current password stops soon", async () => {
  const user = await createUser();
  let status;
  for (let i = 0; i < 21; i++) ({ status } = await change(user, { password: NEW, current: `guess ${i}` }));
  assert.equal(status, 429);
  assert.equal((await change(user, { password: NEW, current: PASSWORD })).status, 429);
});

const shown = (value, unit, decimals, units) => {
  const { unit: to, decimals: d, of } = inUnits({ unit, decimals }, units);
  return `${of(value).toFixed(d)} ${to}`;
};
test("units that are known are converted, both ways", () => {
  assert.equal(shown(21.4, "°C", 1, "us"), "70.5 °F");
  assert.equal(shown(-40, "°C", 0, "us"), "-40 °F");
  assert.equal(shown(12.5, "mm", 1, "us"), "0.49 in");
  assert.equal(shown(5, "mm", 0, "us"), "0.20 in", "5 mm isn't 0 in");
  assert.equal(shown(100.9, "kPa", 1, "us"), "29.80 inHg");
  assert.equal(shown(1009, "hPa", 0, "us"), "29.80 inHg");
  assert.equal(shown(2, "m", 2, "us"), "6.56 ft");
  assert.equal(shown(10, "m/s", 1, "us"), "22.4 mph");
  assert.equal(shown(100, "km/h", 0, "us"), "62 mph");
  assert.equal(shown(70.52, "°F", 1, "metric"), "21.4 °C");
  assert.equal(shown(1, "in", 2, "metric"), "25.4 mm");
  assert.equal(shown(10, "ft", 1, "metric"), "3.05 m");
});

test("anything else stays as it was set up", () => {
  assert.equal(shown(21.4, "°C", 1, "set"), "21.4 °C");
  assert.equal(shown(21.4, "°C", 1, undefined), "21.4 °C");
  assert.equal(shown(21.4, "°C", 1, "metric"), "21.4 °C", "metric already");
  assert.equal(shown(70, "°F", 0, "us"), "70 °F");
  for (const unit of ["%", "V", "µg/m³", "bananas", "", "constructor", "__proto__"]) for (const units of UNITS) assert.equal(shown(3, unit, 1, units), `3.0 ${unit}`);
});

test("units are known however they are typed", () => {
  for (const unit of ["°C", "ºC", "° c", "degC", "Celsius"]) assert.equal(shown(0, unit, 0, "us"), "32 °F", unit);
  for (const unit of ["m3/s", "m³/s"]) assert.equal(shown(1, unit, 1, "us"), "35.3 ft³/s", unit);
  // Not the same thing: a coulomb, a mega.
  for (const unit of ["C", "F", "MM", "M"]) assert.equal(shown(1, unit, 0, "us"), `1 ${unit}`);
});

test("times are those of the place, of the person, or UTC", () => {
  assert.equal(zoneFor("Asia/Makassar", "site"), "Asia/Makassar");
  assert.equal(zoneFor("Asia/Makassar", undefined), "Asia/Makassar");
  assert.equal(zoneFor("Asia/Makassar", "utc"), "UTC");
  assert.equal(zoneFor("Asia/Makassar", "mine"), ownTimeZone());
  assert.equal(zoneFor(undefined, "site"), ownTimeZone(), "a list with several places");
  assert.equal(zoneFor(undefined, "utc"), "UTC");
});
