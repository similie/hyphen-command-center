import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { PASSWORD, ROLE, createUser, del, get, patch, post, put, redis, setConfig, sql } from "./support/app.mjs";

const HASH = /\$2[aby]\$/;
const clean = (what, res) => {
  assert.doesNotMatch(res.text, HASH, `${what}: ${res.text.slice(0, 200)}`);
  for (const value of Object.values(res.cookies)) assert.doesNotMatch(JSON.stringify(jwt.decode(value) ?? value), HASH, `${what}: cookie`);
};

test("a password hash never leaves the server, whoever asks", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  const manager = await createUser({ role: ROLE.USER_MANAGER });
  const user = await createUser();
  for (const as of [admin, manager]) {
    const one = await get(`/api/v1/users/${user.uid}`, { as });
    assert.equal(one.json.username, user.username);
    clean("one user", one);
    const list = await get(`/api/v1/users/people?list=people&search=${user.username}`, { as });
    assert.equal(list.json.count, 1);
    clean("the list", list);
    clean("the page", await get("/users", { as }));
    clean("a change", await put("/api/v1/users", { values: { name: "New name" }, where: { uid: user.uid } }, { as }));
    clean("a profile change", await patch(`/api/v1/users/${user.uid}/profile`, { name: "Again" }, { as }));
  }
  clean("your own record", await get(`/api/v1/users/${user.uid}`, { as: user }));
  clean("your own profile", await patch(`/api/v1/users/${user.uid}/profile`, { name: "Mine" }, { as: user }));
  clean("signing in", await post("/api/v1/users/login", { identifier: user.username, password: PASSWORD }));
  await put("/api/v1/users", { values: { role: ROLE.BLOCKED }, where: { uid: user.uid } }, { as: admin });
  const removed = await del("/api/v1/users", { uid: user.uid }, { as: admin });
  assert.equal(removed.status, 200);
  clean("removing someone", removed);
});

const settings = async () => (await sql`select * from config where key = 'Similie'`)[0];

test("only an admin changes the site settings", async () => {
  const before = await settings();
  for (const role of [undefined, ROLE.BLOCKED, ROLE.GUEST, ROLE.VISITOR, ROLE.MANAGER, ROLE.USER_MANAGER]) {
    const as = role === undefined ? undefined : await createUser({ role });
    const res = await put("/api/v1/config/site", { values: { applicationApi: "https://elsewhere.test/" }, where: { id: before.id } }, { as });
    assert.ok([401, 403].includes(res.status), `role ${role} -> ${res.status}`);
  }
  assert.deepEqual(await settings(), before);

  const as = await createUser({ role: ROLE.ADMIN });
  const res = await put("/api/v1/config/site", { values: { siteName: "Renamed" }, where: { id: before.id } }, { as });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json[0].siteName, "Renamed");
  assert.equal((await settings()).site_name, "Renamed");
  assert.match((await get("/signin")).text, /Renamed/, "and the site uses it at once");
  await setConfig({ site_name: before.site_name });
});

test("a settings change touches this site's settings and nothing else", async () => {
  const as = await createUser({ role: ROLE.ADMIN });
  const { id } = await settings();
  const [other] = await sql`insert into config (id, key, site_name, site_description) values (902, 'other', 'Other', 'x') returning *`;
  try {
    for (const where of [{}, undefined, { id: other.id }, { id: [id, other.id] }, { siteName: "Other" }])
      assert.equal((await put("/api/v1/config/site", { values: { siteName: "Hijacked" }, where }, { as })).status, 400, JSON.stringify(where));
    const res = await put("/api/v1/config/site", { values: { siteDescription: "New text", key: "moved", id: 99 }, where: { id } }, { as });
    assert.equal(res.status, 200, res.text);
    const row = await settings();
    assert.equal(row.id, id);
    assert.equal(row.site_description, "New text");
    assert.equal((await sql`select site_name from config where id = ${other.id}`)[0].site_name, "Other");
  } finally {
    await sql`delete from config where id = ${other.id}`;
  }
});

test("the API service is told where this site lives", async () => {
  const as = await createUser({ role: ROLE.ADMIN });
  const { id, application_url } = await settings();
  const told = async () => JSON.parse(await redis.get("command-center-url"));
  await redis.del("command-center-url");
  await setConfig({ application_url });
  await get("/signin");
  assert.equal(await told(), application_url);
  await put("/api/v1/config/site", { values: { applicationURL: "https://moved.example.test" }, where: { id } }, { as });
  assert.equal(await told(), "https://moved.example.test");
  await setConfig({ application_url });
});

test("the address of the map can hold a key, so only people who signed in get it", async () => {
  const as = await createUser({ role: ROLE.ADMIN });
  const { id } = await settings();
  const change = (mapSource) => put("/api/v1/config/site", { values: { mapSource }, where: { id } }, { as });
  const address = "https://maps.example.test/tiles.json?key=ours";
  try {
    const res = await change(` ${address} `);
    assert.equal(res.status, 200, res.text);
    assert.equal((await settings()).map_source, address);
    const visitor = await createUser({ role: ROLE.VISITOR });
    assert.ok((await get("/", { as: visitor })).text.includes("maps.example.test"));
    for (const path of ["/signin", "/signin/__data.json", "/api/v1/users/tap"])
      assert.ok(!(await get(path)).text.includes("maps.example.test"), path);
    for (const wrong of ["javascript:alert(1)", "tiles.json", "ftp://maps.example.test", 5, `https://a.test/${"x".repeat(600)}`])
      assert.equal((await change(wrong)).status, 400, String(wrong));
    assert.equal((await settings()).map_source, address);
    assert.equal((await change("")).status, 200);
    assert.equal((await settings()).map_source, "");
  } finally {
    await setConfig({ map_source: null });
  }
});
