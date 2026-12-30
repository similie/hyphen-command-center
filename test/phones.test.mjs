// Phones that stay signed in: what the app gets, and everything that ends it.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createUser, del, get, hashOf, PASSWORD, patch, post, put, ROLE, setConfig, sql, tokenFor } from "./support/app.mjs";

beforeEach(() => setConfig({ two_factor_auth: false }));
const PHONES = "/api/v1/users/phones";
const signIn = async (user) => (await post("/api/v1/users/login", { identifier: user.username, password: PASSWORD })).cookies.e_ses_val;
const add = (as, name = "iPhone") => post(PHONES, { name }, { as });
const renew = (key) => post(`${PHONES}/renew`, { key });
const list = async (as) => (await get(PHONES, { as })).json;
const works = async (as) => (await get("/api/v1/users/me", { as })).status === 200;
const rows = (user) => sql`select * from phone where person = ${user.uid} order by created_at`;
/** Somebody with a phone that is signed in, and the key it has. */
const withPhone = async (values) => {
  const user = await createUser(values);
  const web = await signIn(user);
  const { status, json } = await add(web);
  assert.equal(status, 200);
  return { user, web, key: json.key };
};

test("a phone signs in again by itself, and each key brings the next one", async () => {
  const { user, web, key } = await withPhone({ role: ROLE.MANAGER });
  assert.match(key, /^hyphen_p_[\w-]{65}$/);
  let now = key;
  const seen = new Set([key]);
  for (let i = 0; i < 4; i++) {
    const res = await renew(now);
    assert.equal(res.status, 200);
    assert.ok(await works(res.cookies.e_ses_val));
    assert.ok(!seen.has(res.json.key));
    assert.equal(res.json.key.slice(0, 31), key.slice(0, 31), "it says which phone this is");
    seen.add((now = res.json.key));
  }
  const [row, more] = await rows(user);
  assert.equal(more, undefined);
  for (const one of seen) for (const part of [one, one.slice(9), one.slice(9, 31)]) assert.ok(!JSON.stringify(row).includes(part), "the database can't give a key away");
  assert.ok(row.given_hashes.includes(hashOf(now)));
  const [phone, ...others] = await list(web);
  assert.equal(others.length, 0);
  assert.deepEqual(Object.keys(phone).sort(), ["createdAt", "lastUsedAt", "name", "uid"]);
  assert.equal(phone.name, "iPhone");
});

test("an answer that got lost doesn't sign a phone out", async () => {
  const { key } = await withPhone();
  // The first answers never arrive. A late one of them still counts.
  const lost = [];
  for (let i = 0; i < 3; i++) lost.push((await renew(key)).json.key);
  assert.equal(new Set(lost).size, 3);
  const late = await renew(lost[0]);
  assert.equal(late.status, 200);
  assert.equal((await renew(late.json.key)).status, 200);
});

test("several at the same moment all get in", async () => {
  const { key } = await withPhone();
  const answers = await Promise.all(Array.from({ length: 5 }, () => renew(key)));
  assert.deepEqual(answers.map(({ status }) => status), [200, 200, 200, 200, 200]);
  assert.equal((await renew(answers[2].json.key)).status, 200);
});

test("a copied key ends the phone, and every session with it", async () => {
  const { user, web, key } = await withPhone();
  const thief = await renew(key);
  const owner = await renew(key);
  assert.equal((await renew(owner.json.key)).status, 200, "the owner is the first to use the next one");
  const refused = await renew(thief.json.key);
  assert.equal(refused.status, 401);
  assert.equal(refused.cookies.e_ses_val, undefined);
  assert.equal((await rows(user)).length, 0);
  for (const session of [web, thief.cookies.e_ses_val, owner.cookies.e_ses_val]) assert.equal(await works(session), false);
});

test("nonsense opens nothing, and ends nothing", async () => {
  const { user, key } = await withPhone();
  const other = "hyphen_p_" + "A".repeat(65);
  for (const wrong of [undefined, null, 5, "", "hyphen_p_", other, `${key}x`, key.slice(0, -1), [key], { key }, key.replace("hyphen_p_", "hyphen_")])
    assert.equal((await renew(wrong)).status, 401, String(wrong));
  assert.equal((await post(`${PHONES}/renew`, undefined)).status, 401);
  assert.equal((await rows(user)).length, 1);
  assert.equal((await renew(key)).status, 200);
});

test("the month counts from the last contact", async () => {
  const { user, web, key } = await withPhone();
  const used = (days) => sql`update phone set last_used_at = now() - ${days} * interval '1 day' where person = ${user.uid}`;
  await used(29);
  const { json } = await renew(key);
  assert.ok((await rows(user))[0].last_used_at > new Date(Date.now() - 60_000), "it starts again");
  await used(31);
  assert.deepEqual(await list(web), []);
  assert.equal((await renew(json.key)).status, 401);
  assert.equal((await rows(user)).length, 0);
});

test("only somebody who just signed in on the app gets a key", async () => {
  const user = await createUser();
  assert.equal((await add(undefined)).status, 401);
  assert.equal((await add(tokenFor(user, {}, { issued: Date.now() - 21 * 60_000 }))).status, 403);
  // A page can't leave this out, so a script that got into one gets no key.
  for (const from of ["same-origin", "none"]) assert.equal((await post(PHONES, { name: "x" }, { as: tokenFor(user), headers: { "sec-fetch-site": from } })).status, 403);
  for (const name of [undefined, "", "  ", 5]) assert.equal((await post(PHONES, { name }, { as: tokenFor(user) })).status, 400);
  assert.equal((await rows(user)).length, 0);
  assert.equal((await add(tokenFor(user), "x".repeat(300))).status, 200);
  assert.equal((await rows(user))[0].name.length, 80);
});

test("a new password, blocking and signing out everywhere end the phones at once", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  const ways = {
    "a new password": async ({ user, web }) => patch(`/api/v1/users/${user.uid}/reset-password`, { password: "another good one", current: PASSWORD }, { as: web }),
    blocking: ({ user }) => put("/api/v1/users", { values: { role: ROLE.BLOCKED }, where: { uid: user.uid } }, { as: admin }),
    "signing out everywhere": ({ user }) => post(`/api/v1/users/${user.uid}/sign-out`, {}, { as: admin }),
  };
  const other = await withPhone();
  for (const [what, end] of Object.entries(ways)) {
    const one = await withPhone();
    const { cookies, json } = await renew(one.key);
    assert.equal((await end(one)).status, 200, what);
    assert.equal(await works(cookies.e_ses_val), false, `${what}: the session on the phone`);
    assert.equal((await renew(json.key)).status, 401, what);
    assert.equal((await rows(one.user)).length, 0, what);
  }
  assert.equal((await renew(other.key)).status, 200, "nobody else's");
});

test("a phone gets a new role by itself", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  const { user, key } = await withPhone();
  const { cookies, json } = await renew(key);
  assert.equal((await put("/api/v1/users", { values: { role: ROLE.MANAGER }, where: { uid: user.uid } }, { as: admin })).status, 200);
  assert.equal(await works(cookies.e_ses_val), false);
  const again = await renew(json.key);
  assert.equal(again.status, 200);
  assert.equal((await get("/api/v1/users/me", { as: again.cookies.e_ses_val })).json.role, ROLE.MANAGER);
});

test("signing out in a browser leaves the phone alone, and on the phone it ends it", async () => {
  const { user, web, key } = await withPhone();
  assert.equal((await post("/api/v1/users/logout", {}, { as: web })).status, 200);
  assert.equal(await works(web), false);
  const { status, json, cookies } = await renew(key);
  assert.equal(status, 200);
  for (const phone of [undefined, 5, "nonsense"]) assert.equal((await post("/api/v1/users/logout", { phone })).status, 200);
  assert.equal((await rows(user)).length, 1);
  assert.equal((await post("/api/v1/users/logout", { phone: json.key }, { as: cookies.e_ses_val })).status, 200);
  assert.equal((await rows(user)).length, 0);
  assert.equal((await renew(json.key)).status, 401);
});

test("you end your own phones only, and stay signed in where you do it", async () => {
  const mine = await withPhone();
  const theirs = await withPhone();
  const second = (await add(mine.web, "Pixel 9")).json.key;
  const [{ uid }] = await list(theirs.web);
  assert.equal((await del(`${PHONES}/${uid}`, {}, { as: mine.web })).status, 404);
  assert.equal((await del(`${PHONES}/nonsense`, {}, { as: mine.web })).status, 404);
  assert.equal((await del(`${PHONES}/${uid}`, {})).status, 401);

  const lost = (await list(mine.web)).find(({ name }) => name === "iPhone");
  const onPhone = (await renew(mine.key)).cookies.e_ses_val;
  await new Promise((r) => setTimeout(r, 5));
  const { status, cookies } = await del(`${PHONES}/${lost.uid}`, {}, { as: mine.web });
  assert.equal(status, 200);
  assert.ok(await works(cookies.e_ses_val), "here");
  assert.equal(await works(onPhone), false, "the lost phone, at once");
  assert.equal((await renew(second)).status, 200, "the other one signs in by itself");
  assert.deepEqual((await list(cookies.e_ses_val)).map(({ name }) => name), ["Pixel 9"]);
  assert.equal((await rows(theirs.user)).length, 1);
});

test("when codes are switched on, a phone without one signs in again", async () => {
  const { user, key } = await withPhone();
  await setConfig({ two_factor_auth: true });
  assert.equal((await renew(key)).status, 401);
  assert.equal((await rows(user)).length, 0);
  // This one read a code from an email.
  const { json } = await add(tokenFor(user, {}, { code: true }));
  const { cookies } = await renew(json.key);
  assert.ok(await works(cookies.e_ses_val));
});

test("the ones that weren't used for longest make room", async () => {
  const { user, web } = await withPhone();
  for (let i = 1; i <= 11; i++) await add(web, `phone ${i}`);
  const names = (await list(web)).map(({ name }) => name);
  assert.equal(names.length, 10);
  assert.ok(!names.includes("iPhone") && !names.includes("phone 1") && names.includes("phone 11"));
  assert.equal((await rows(user)).length, 10);
});

test("a person who is removed takes the phones along", async () => {
  const { user } = await withPhone();
  await sql`delete from "user" where uid = ${user.uid}`;
  assert.equal((await rows(user)).length, 0);
});
