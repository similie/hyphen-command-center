import { test } from "node:test";
import assert from "node:assert/strict";
import { PASSWORD, ROLE, createUser, del, findUser, get, mailTo, patch, post, put, sql } from "./support/app.mjs";

const change = (as, uid, values) => put("/api/v1/users", { values, where: { uid } }, { as });
const profile = (as, uid, values) => patch(`/api/v1/users/${uid}/profile`, values, { as });
const setPassword = (as, uid, password = "set by somebody") => patch(`/api/v1/users/${uid}/reset-password`, { password }, { as });
const sendLink = (as, uid) => post(`/api/v1/users/${uid}/reset-password`, {}, { as });
const remove = (as, body) => del("/api/v1/users", body, { as });
const add = (as, role) => {
  const tag = Math.random().toString(36).slice(2, 10);
  return post("/api/v1/users", { name: "New", username: `new-${tag}`, email: `new-${tag}@example.test`, role, password: "typed by somebody" }, { as });
};
const refused = async (user, attempts) => {
  const before = await findUser(user.uid);
  for (const [what, attempt] of Object.entries(attempts)) {
    const res = await attempt();
    assert.ok([400, 401, 403].includes(res.status), `${what} -> ${res.status} ${res.text.slice(0, 120)}`);
    assert.deepEqual(await findUser(user.uid), before, what);
  }
};

test("only an admin can make an admin", async () => {
  const manager = await createUser({ role: ROLE.USER_MANAGER });
  const other = await createUser({ role: ROLE.MANAGER });
  await refused(manager, {
    "own role": () => change(manager, manager.uid, { role: ROLE.ADMIN }),
    "own profile": () => profile(manager, manager.uid, { role: ROLE.ADMIN }),
  });
  await refused(other, {
    "someone else": () => change(manager, other.uid, { role: ROLE.ADMIN }),
    "someone else's profile": () => profile(manager, other.uid, { role: ROLE.ADMIN }),
  });
  assert.equal((await add(manager, ROLE.ADMIN)).status, 403);
  assert.equal((await add(manager, ROLE.USER_MANAGER)).status, 200);

  const admin = await createUser({ role: ROLE.ADMIN });
  assert.equal((await add(admin, ROLE.ADMIN)).status, 200);
  assert.equal((await change(admin, other.uid, { role: ROLE.ADMIN })).status, 200);
  assert.equal((await findUser(other.uid)).role, ROLE.ADMIN);
});

test("only an admin can change, reset or remove an admin", async () => {
  const manager = await createUser({ role: ROLE.USER_MANAGER });
  const admin = await createUser({ role: ROLE.ADMIN });
  await refused(admin, {
    name: () => change(manager, admin.uid, { name: "Changed" }),
    email: () => change(manager, admin.uid, { email: "mine@example.test" }),
    role: () => change(manager, admin.uid, { role: ROLE.VISITOR }),
    active: () => change(manager, admin.uid, { active: false }),
    profile: () => profile(manager, admin.uid, { name: "Changed" }),
    password: () => setPassword(manager, admin.uid),
    link: () => sendLink(manager, admin.uid),
    remove: () => remove(manager, { uid: admin.uid }),
  });
  assert.equal((await mailTo(admin.email, { wait: 200 })).length, 0);
  const other = await createUser({ role: ROLE.ADMIN });
  for (const values of [{ name: "Changed" }, { role: ROLE.BLOCKED }]) assert.equal((await change(other, admin.uid, values)).status, 200);
  assert.equal((await remove(other, { uid: admin.uid })).status, 200);
});

test("nobody changes their own role or switches themselves off", async () => {
  for (const role of [ROLE.VISITOR, ROLE.MANAGER, ROLE.USER_MANAGER, ROLE.ADMIN]) {
    const user = await createUser({ role });
    const attempts = {};
    for (const values of [{ role: ROLE.ADMIN }, { role: ROLE.GUEST }, { active: false }].filter((v) => v.role !== role)) {
      attempts[`${role} ${JSON.stringify(values)}`] = () => change(user, user.uid, values);
      attempts[`${role} profile ${JSON.stringify(values)}`] = () => profile(user, user.uid, values);
    }
    await refused(user, { ...attempts, remove: () => remove(user, { uid: user.uid }) });
  }
});

for (const [what, act] of [
  ["demoting", (as, uid) => change(as, uid, { role: ROLE.VISITOR })],
  ["switching off", (as, uid) => change(as, uid, { active: false })],
  ["blocking", (as, uid) => change(as, uid, { role: ROLE.BLOCKED })],
]) {
  test(`two admins ${what} each other at the same moment leaves one`, async () => {
    const others = (await sql`update "user" set active = false where role = ${ROLE.ADMIN} and active returning uid`).map((u) => u.uid);
    try {
      for (let i = 0; i < 5; i++) {
        const [a, b] = [await createUser({ role: ROLE.ADMIN }), await createUser({ role: ROLE.ADMIN })];
        const all = await Promise.all([act(a, b.uid), act(b, a.uid)]);
        const left = await sql`select uid from "user" where role = ${ROLE.ADMIN} and active`;
        assert.equal(left.length, 1, all.map((r) => r.status).join());
        await sql`update "user" set active = false where role = ${ROLE.ADMIN}`;
      }
    } finally {
      await sql`update "user" set active = true where uid in ${sql(others)}`;
    }
  });
}

test("one request changes or removes one person, chosen by id", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  const [one, two] = [await createUser(), await createUser()];
  const everyone = `Everyone ${Date.now()}`;
  const count = async () => (await sql`select count(*)::int as n from "user"`)[0].n;
  const before = await count();
  for (const where of [{}, undefined, null, { active: true }, { role: ROLE.VISITOR }, { uid: [one.uid, two.uid] }, { uid: { like: "" } }, { uid: "" }, { username: one.username }]) {
    const what = JSON.stringify(where);
    assert.equal((await put("/api/v1/users", { values: { name: everyone }, where }, { as: admin })).status, 400, `change ${what}`);
    assert.equal((await remove(admin, where ?? {})).status, 400, `remove ${what}`);
  }
  assert.equal((await sql`select 1 from "user" where name = ${everyone}`).length, 0);
  assert.equal(await count(), before);
  assert.equal((await remove(admin, { uid: "00000000-0000-4000-8000-000000000000" })).status, 404);
});

test("only named details can be changed, whatever else is sent", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  const user = await createUser();
  const res = await change(admin, user.uid, {
    ...(await get(`/api/v1/users/${user.uid}`, { as: admin })).json,
    name: "New name", username: `n-${user.username}`, phone: "+67012345", bio: "Hello", email: `n-${user.email}`,
    password: "typed by the admin", resetPassword: true, registered: true, applicationComplete: true, created_at: "2001-01-01T00:00:00Z",
  });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json[0].name, "New name");
  const { updated_at, ...after } = await findUser(user.uid);
  const { updated_at: _, ...expected } = { ...user, name: "New name", username: `n-${user.username}`, phone: "+67012345", bio: "Hello", email: `n-${user.email}` };
  assert.deepEqual(after, expected);

  await refused(user, Object.fromEntries([{ name: "" }, { name: 5 }, { role: 9 }, { role: "5" }, { active: "yes" }, { email: "nonsense" }].map((v) => [JSON.stringify(v), () => change(admin, user.uid, v)])));
  const taken = await createUser();
  for (const values of [{ username: taken.username }, { email: taken.email }]) assert.equal((await change(admin, user.uid, values)).status, 409, JSON.stringify(values));
});

test("nobody sets or tests someone else's password, they get a link instead", async () => {
  const user = await createUser();
  for (const role of [ROLE.VISITOR, ROLE.MANAGER, ROLE.USER_MANAGER, ROLE.ADMIN]) {
    const as = await createUser({ role });
    await refused(user, { password: () => setPassword(as, user.uid), profile: () => profile(as, user.uid, { password: "set by somebody" }).then((r) => (r.status === 200 ? { ...r, status: 403 } : r)) });
    assert.equal((await post(`/api/v1/users/${user.uid}/valid-password`, { password: PASSWORD }, { as })).status, 403);
    const allowed = role >= ROLE.USER_MANAGER;
    const res = await sendLink(as, user.uid);
    assert.equal(res.status, allowed ? 200 : 403, `role ${role}`);
    if (allowed) assert.deepEqual(res.json, { sent: true });
  }
  const mail = await mailTo(user.email);
  assert.equal(mail.length, 2);
  const signIn = (password) => post("/api/v1/users/login", { identifier: user.username, password });
  assert.equal((await signIn(PASSWORD)).status, 200, "the old password works until the link is used");
  const [first, last] = mail.map((m) => m.body.match(/forgot-password\/([0-9a-f]+)/)[1]);
  assert.equal((await post("/api/v1/users/account/password/change", { token: first, password: "their own choice" })).status, 400);
  assert.deepEqual((await post("/api/v1/users/account/password/change", { token: last, password: "their own choice" })).json, { ok: true });
  assert.equal((await signIn("their own choice")).status, 200);
});

test("if the link can't be emailed, only an admin gets it", async () => {
  const user = await createUser({ email: `undeliverable-${Date.now()}@example.test` });
  assert.deepEqual((await sendLink(await createUser({ role: ROLE.USER_MANAGER }), user.uid)).json, { sent: false });
  const res = await sendLink(await createUser({ role: ROLE.ADMIN }), user.uid);
  assert.equal(res.json.sent, false);
  assert.match(res.json.link, /\/account\/forgot-password\/[0-9a-f]+$/);
});

test("people still manage their own profile and password, and managers manage others", async () => {
  const user = await createUser();
  assert.equal((await profile(user, user.uid, { name: "My name", bio: "Hi" })).json.name, "My name");
  assert.deepEqual((await post(`/api/v1/users/${user.uid}/valid-password`, { password: PASSWORD }, { as: user })).json, { valid: true });
  assert.equal((await setPassword(user, user.uid, "short")).status, 400);
  assert.equal((await setPassword(user, user.uid, "my own new password")).status, 200);

  const stranger = await createUser();
  await refused(stranger, { change: () => change(user, stranger.uid, { name: "x" }), profile: () => profile(user, stranger.uid, { name: "x" }), remove: () => remove(user, { uid: stranger.uid }) });
  await refused(stranger, { "signed out": () => change(undefined, stranger.uid, { name: "x" }), "signed out remove": () => remove(undefined, { uid: stranger.uid }) });

  const manager = await createUser({ role: ROLE.USER_MANAGER });
  for (const values of [{ role: ROLE.MANAGER }, { role: ROLE.USER_MANAGER }, { role: ROLE.BLOCKED }, { active: false }, { active: true, role: ROLE.VISITOR }, { role: ROLE.BLOCKED }])
    assert.equal((await change(manager, stranger.uid, values)).status, 200, JSON.stringify(values));
  assert.equal((await remove(manager, { uid: stranger.uid })).status, 200);
});
