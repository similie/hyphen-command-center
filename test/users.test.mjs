import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { test } from "node:test";
import { appLog, createUser, del, findUser, get, hashOf, mailTo, PASSWORD, post, put, redis, ROLE, setConfig, sql } from "./support/app.mjs";
import { asSeen, FOR_ROLE, MAY, ROLE_ABOUT, ROLE_NAMES } from "../src/lib/roles.ts";
import { MESSAGE_FOR_ENDED, linkLasts } from "../src/lib/people.ts";

await get("/signin");

const CHOSEN = "a password they chose";
const address = (start = "new") => `${start}-${randomUUID().slice(0, 8)}@example.test`;
const invite = (as, values = {}) => post("/api/v1/users", { name: "New Person", email: address(), role: ROLE.MANAGER, ...values }, { as });
const again = (as, uid) => post(`/api/v1/users/invitations/${uid}`, {}, { as });
const withdraw = (as, uid) => del(`/api/v1/users/invitations/${uid}`, undefined, { as });
const change = (as, uid, values) => put("/api/v1/users", { values, where: { uid } }, { as });
const remove = (as, uid) => del("/api/v1/users", { uid }, { as });
const signOut = (as, uid) => post(`/api/v1/users/${uid}/sign-out`, {}, { as });
const list = (as, which, search = "", page = 1) => get(`/api/v1/users/people?list=${which}&page=${page}&search=${encodeURIComponent(search)}`, { as });
const names = async (as, which, search) => (await list(as, which, search)).json.people.map(({ name }) => name);
const secretIn = (text) => text.match(/\/account\/invitation\/([\w-]{40,})/)?.[1];
const accept = (token, values = {}) => post("/api/v1/users/account/complete", { token, name: "New Person", username: `new-${randomUUID().slice(0, 8)}`, password: CHOSEN, ...values });
const signIn = (identifier, password = PASSWORD, cookies = {}) => post("/api/v1/users/login", { identifier, password }, { cookies });
const invited = async (email) => (await sql`select * from registration where email = ${email}`)[0];
const works = async (token) => (await get("/api/v1/users/session", { as: token })).json?.ok === true;

test("an invited person chooses their own username and password, and gets the role they were invited with", async () => {
  const admin = await createUser({ role: ROLE.ADMIN, name: "Ada Admin" });
  const email = address();
  const res = await invite(admin, { email });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.sent, true);
  assert.equal((await sql`select 1 from "user" where email = ${email}`).length, 0, "nobody is there yet");

  const [mail] = await mailTo(email);
  assert.match(mail.body, /Ada Admin invited you/);
  assert.match(mail.body, /own username and password/);
  const token = secretIn(mail.body);
  assert.ok(token, mail.body);
  assert.match((await get(`/account/invitation/${token}`)).text, new RegExp(email));

  const username = `mine-${randomUUID().slice(0, 8)}`;
  const joined = await accept(token, { username, role: ROLE.ADMIN, email: "other@example.test" });
  assert.equal(joined.status, 200, joined.text);
  assert.ok(await works(joined.cookies.e_ses_val));
  const [user] = await sql`select * from "user" where email = ${email}`;
  assert.deepEqual([user.username, user.role, user.reset_password, user.active], [username, ROLE.MANAGER, false, true]);
  assert.equal((await signIn(username, CHOSEN)).status, 200);

  const row = await invited(email);
  assert.equal(row.active, false);
  assert.equal(row.invited_by, admin.uid);
  assert.ok(row.used_at);
  assert.equal((await accept(token)).status, 401, "it works once");
});

test("an invitation can be accepted once, also by six requests at the same moment", async () => {
  const email = address();
  await invite(await createUser({ role: ROLE.ADMIN }), { email });
  const token = secretIn((await mailTo(email))[0].body);
  const all = await Promise.all(Array.from({ length: 6 }, () => accept(token)));
  assert.equal(all.filter((r) => r.status === 200).length, 1, all.map((r) => r.status).join());
  assert.equal((await sql`select 1 from "user" where email = ${email}`).length, 1);
});

test("only an admin invites an admin, and touches that invitation afterwards", async () => {
  const [admin, manager] = [await createUser({ role: ROLE.ADMIN }), await createUser({ role: ROLE.USER_MANAGER })];
  assert.equal((await invite(manager, { role: ROLE.ADMIN })).status, 403);
  assert.equal((await invite(manager, { role: ROLE.USER_MANAGER })).status, 200);
  const email = address();
  const { uid } = (await invite(admin, { role: ROLE.ADMIN, email })).json;
  for (const act of [again, withdraw]) assert.equal((await act(manager, uid)).status, 403);
  assert.ok((await invited(email)).active);
  assert.equal((await again(admin, uid)).status, 200);
  assert.equal((await withdraw(admin, uid)).status, 200);
});

test("managers, visitors and strangers can't use any of it", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  const other = await createUser();
  const email = address();
  const { uid } = (await invite(admin, { email })).json;
  const before = [await invited(email), await findUser(other.uid)];
  for (const as of [undefined, await createUser({ role: ROLE.VISITOR }), await createUser({ role: ROLE.MANAGER })]) {
    for (const [what, res] of Object.entries({
      list: await list(as, "people"), invited: await list(as, "invited"), invite: await invite(as), again: await again(as, uid), withdraw: await withdraw(as, uid),
      "sign out": await signOut(as, other.uid), role: await change(as, other.uid, { role: ROLE.MANAGER }), remove: await remove(as, other.uid),
    })) assert.ok([401, 403].includes(res.status), `${as?.role} ${what} -> ${res.status}`);
  }
  assert.deepEqual([await invited(email), await findUser(other.uid)], before);
});

test("the secret of an invitation is in the email only", async () => {
  const [admin, manager] = [await createUser({ role: ROLE.ADMIN }), await createUser({ role: ROLE.USER_MANAGER })];
  const email = address();
  const res = await invite(admin, { role: ROLE.ADMIN, email });
  const token = secretIn((await mailTo(email))[0].body);
  const seen = await list(manager, "invited", email);
  assert.equal(seen.json.count, 1);
  const row = await invited(email);
  const hash = createHash("sha256").update(token).digest("hex");
  assert.equal(row.link_hash, hash);
  for (const [where, text] of Object.entries({ answer: res.text, list: seen.text, database: JSON.stringify([row, await sql`select * from email where email = ${email}`]), log: await appLog() })) {
    assert.ok(!text.includes(token), `the secret is in the ${where}`);
    if (where !== "database") assert.ok(!text.includes(hash), `the hash is in the ${where}`);
  }
  // Its id is in the list, and opens nothing.
  const { uid } = seen.json.people[0];
  assert.equal((await post("/api/v1/users/account/complete", { uid, name: "Thief", username: "thief-in-the-list", password: CHOSEN })).status, 401);
  assert.equal((await accept(uid)).status, 401);
  assert.equal((await accept(hash)).status, 401);
  assert.equal((await get(`/api/v1/users/account/verify/${uid}`)).location, "/account/signup");
  assert.equal((await invited(email)).verified, false);
  assert.equal((await post("/api/v1/users/account/invite/resend", { token: uid })).status, 403);
  assert.equal((await post("/api/v1/users/valid", { username: "somebody" }, { headers: { token: uid } })).status, 401);
  assert.deepEqual((await post("/api/v1/users/valid", { username: manager.username }, { headers: { token } })).json, { username: false });
});

test("a link works for 7 days, sending again replaces it, withdrawing ends it", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  const email = address();
  const { uid } = (await invite(admin, { email })).json;
  const first = secretIn((await mailTo(email))[0].body);
  const days = (+new Date((await invited(email)).expires_at) - Date.now()) / 86_400_000;
  assert.ok(days > 6.99 && days <= 7, `${days} days`);
  await sql`update registration set expires_at = now() - interval '1 minute' where uid = ${uid}`;
  assert.equal((await accept(first)).status, 401, "too late");
  assert.doesNotMatch((await get(`/account/invitation/${first}`)).text, new RegExp(email));
  assert.equal((await list(admin, "invited", email)).json.count, 1, "still there, to send again");

  assert.deepEqual((await again(admin, uid)).json, { uid, sent: true });
  const second = secretIn((await mailTo(email, { count: 2 }))[1].body);
  assert.notEqual(second, first);
  assert.equal((await accept(first)).status, 401);
  assert.equal((await withdraw(admin, uid)).status, 200);
  assert.equal((await accept(second)).status, 401);
  assert.equal((await list(admin, "invited", email)).json.count, 0);
  for (const act of [again, withdraw]) for (const id of [uid, "nonsense"]) assert.equal((await act(admin, id)).status, 404);
  assert.equal((await invite(admin, { email })).status, 200, "they can be invited again");
});

test("an address is here once, however it is typed", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  const user = await createUser();
  assert.equal((await invite(admin, { email: user.email.toUpperCase() })).status, 409);
  const email = address();
  assert.equal((await invite(admin, { email: `  ${email.replace("new", "NEW")} ` })).status, 200);
  assert.ok(await invited(email), "kept in small letters, so signing in works");
  assert.equal((await invite(admin, { email })).status, 409);
  for (const values of [{ name: "" }, { name: 5 }, { email: "nonsense" }, { email: ["a@example.test"] }, { role: ROLE.GUEST }, { role: ROLE.BLOCKED }, { role: 6 }, { role: "3" }, { role: undefined }])
    assert.equal((await invite(admin, values)).status, 400, JSON.stringify(values));
});

test("when the invitation can't be emailed, only an admin gets the link", async () => {
  const [admin, manager] = [await createUser({ role: ROLE.ADMIN }), await createUser({ role: ROLE.USER_MANAGER })];
  const res = await invite(admin, { email: address("undeliverable") });
  assert.equal(res.json.sent, false);
  assert.equal((await accept(secretIn(res.json.link))).status, 200);
  const other = await invite(manager, { email: address("undeliverable") });
  assert.equal(other.json.sent, false);
  assert.equal(other.json.link, undefined);
  assert.equal((await again(manager, other.json.uid)).json.link, undefined);
  assert.ok((await again(admin, other.json.uid)).json.link);
});

test("someone who was invited and signs up by themselves gets one account", async () => {
  await setConfig({ public_site: true, default_role: ROLE.GUEST });
  const admin = await createUser({ role: ROLE.ADMIN });
  const email = address();
  await invite(admin, { email });
  const token = secretIn((await mailTo(email))[0].body);
  assert.equal((await post("/api/v1/users/account/start", { name: "New Person", email })).status, 200);
  const link = (await mailTo(email, { count: 2 }))[1].body.match(/account\/verify\/([0-9a-f-]{36})/)[1];
  await get(`/api/v1/users/account/verify/${link}`);
  const done = (values) => post("/api/v1/users/account/complete", { name: "New Person", username: `own-${randomUUID().slice(0, 8)}`, password: CHOSEN, ...values });
  assert.equal((await done({ uid: link })).status, 200);
  assert.equal((await done({ token })).status, 401);
  assert.equal((await list(admin, "invited", email)).json.count, 0);
  assert.equal((await list(admin, "waiting", email)).json.count, 1);
});

test("an invitation from before this version still works", async () => {
  const user = await createUser({ reset_password: true, role: ROLE.MANAGER });
  const token = randomUUID().replaceAll("-", "");
  await sql`insert into verification_token ${sql({ user_id: user.uid, token: hashOf(token), context: "invitation" })}`;
  assert.equal((await get(`/account/forgot-password/${token}`)).status, 200);
  assert.deepEqual((await post("/api/v1/users/account/password/change", { token, password: CHOSEN })).json, { ok: true });
  assert.equal((await signIn(user.username, CHOSEN)).status, 200);
});

test("someone who asked to join is let in with a role, and hears about it once", async () => {
  await setConfig({ public_site: true, default_role: ROLE.GUEST });
  const manager = await createUser({ role: ROLE.USER_MANAGER });
  const guest = await createUser({ role: ROLE.GUEST });
  assert.equal((await signIn(guest.username)).status, 403);
  assert.deepEqual((await list(manager, "waiting", guest.email)).json.people.map(({ uid }) => uid), [guest.uid]);
  assert.equal((await change(manager, guest.uid, { role: ROLE.ADMIN })).status, 403);
  const res = await change(manager, guest.uid, { role: ROLE.MANAGER });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json[0].told, true);
  const [mail] = await mailTo(guest.email);
  assert.match(mail.subject, /You can sign in/);
  assert.match(mail.body, /look after devices/);
  assert.match(mail.body, /\/signin/);
  assert.equal((await signIn(guest.username)).status, 200);
  assert.equal((await change(manager, guest.uid, { role: ROLE.VISITOR })).json[0].told, undefined);
  assert.equal((await mailTo(guest.email, { wait: 400, count: 2 })).length, 1, "another role later is no news");
  const unreachable = await createUser({ role: ROLE.GUEST, email: address("undeliverable") });
  assert.equal((await change(manager, unreachable.uid, { role: ROLE.VISITOR })).json[0].told, false);
});

test("someone who was declined can ask again", async () => {
  await setConfig({ public_site: true, default_role: ROLE.GUEST });
  const manager = await createUser({ role: ROLE.USER_MANAGER });
  const email = address();
  const start = () => post("/api/v1/users/account/start", { name: "Lab partner", email });
  const join = async (nth) => {
    assert.equal((await start()).status, 200, `time ${nth}`);
    const uid = (await mailTo(email, { count: nth }))[nth - 1].body.match(/account\/verify\/([0-9a-f-]{36})/)[1];
    await get(`/api/v1/users/account/verify/${uid}`);
    assert.equal((await post("/api/v1/users/account/complete", { uid, name: "Lab partner", username: `lab-${uid.slice(0, 8)}`, password: CHOSEN })).status, 200);
    return uid;
  };
  const first = await join(1);
  assert.equal((await start()).status, 200);
  assert.equal((await mailTo(email, { count: 2 }))[1].subject, "You have an account already", "it waits");
  assert.equal((await remove(manager, first)).status, 200);
  await join(3);
  assert.equal((await list(manager, "waiting", email)).json.count, 1);
});

test("a blocked person is out at once, can't come back, and returns as a visitor", async () => {
  const [admin, user] = [await createUser({ role: ROLE.ADMIN }), await createUser({ role: ROLE.MANAGER })];
  const token = (await signIn(user.username)).cookies.e_ses_val;
  assert.ok(await works(token));
  assert.equal((await change(admin, user.uid, { role: ROLE.BLOCKED })).status, 200);
  assert.ok(!(await works(token)));
  assert.ok(Number(await redis.get(`session-valid-after:${user.uid}`)) > Date.now() - 5000, "the API service reads this");
  assert.equal((await signIn(user.username)).status, 401);
  const [row] = (await list(admin, "blocked", user.email)).json.people;
  assert.ok(Date.now() - new Date(row.at) < 5000);
  assert.deepEqual(await names(admin, "people", user.email), []);
  assert.equal((await change(admin, user.uid, { role: ROLE.VISITOR, active: true })).status, 200);
  assert.equal((await signIn(user.username)).status, 200);
  assert.equal((await findUser(user.uid)).role, ROLE.VISITOR);
});

test("signing someone out ends every session, and their browsers need the code again", async () => {
  await setConfig({ two_factor_auth: true });
  try {
    const [manager, user, other] = [await createUser({ role: ROLE.USER_MANAGER }), await createUser(), await createUser()];
    const enter = async ({ username, email }) => {
      const step = await signIn(username);
      const code = (await mailTo(email)).at(-1).body.match(/\b\d{5}\b/)[0];
      return { ...step.cookies, ...(await post("/api/v1/users/account/otp/verify", { code }, { cookies: step.cookies })).cookies };
    };
    const [browser, bystander] = [await enter(user), await enter(other)];
    const trusted = { "s-trusted-browser": browser["s-trusted-browser"] };
    assert.equal((await signIn(user.username, PASSWORD, trusted)).json.code, undefined, "this browser is known");
    assert.equal((await signOut(manager, user.uid)).status, 200);
    assert.ok(!(await works(browser.e_ses_val)));
    assert.ok(await works(bystander.e_ses_val));
    assert.equal((await signIn(user.username, PASSWORD, trusted)).json.code, true, "a code again");
    const admin = await createUser({ role: ROLE.ADMIN });
    assert.equal((await signOut(manager, admin.uid)).status, 403);
    assert.equal((await signOut(manager, randomUUID())).status, 404);
  } finally {
    await setConfig({ two_factor_auth: false });
  }
});

test("blocking someone withdraws the invitations they sent, and only those", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  const [leaving, staying] = [await createUser({ role: ROLE.USER_MANAGER }), await createUser({ role: ROLE.USER_MANAGER })];
  const theirs = [address("open"), address("used"), address("other")];
  for (const [i, by] of [leaving, leaving, staying].entries()) assert.equal((await invite(by, { email: theirs[i] })).status, 200);
  const tokens = await Promise.all(theirs.map(async (to) => secretIn((await mailTo(to))[0].body)));
  const join = (token, username) => post("/api/v1/users/account/complete", { token, name: "New Person", username, password: CHOSEN });
  assert.equal((await join(tokens[1], `used-${randomUUID().slice(0, 8)}`)).status, 200);

  // Another role alone doesn't withdraw anything.
  assert.equal((await change(admin, leaving.uid, { role: ROLE.MANAGER })).status, 200);
  assert.equal((await list(admin, "invited", theirs[0])).json.count, 1);

  assert.equal((await change(admin, leaving.uid, { role: ROLE.BLOCKED })).status, 200);
  assert.equal((await list(admin, "invited", theirs[0])).json.count, 0);
  assert.equal((await join(tokens[0], `open-${randomUUID().slice(0, 8)}`)).status, 401);
  // Who joined before stays, and so does what others sent.
  assert.equal((await list(admin, "people", theirs[1])).json.count, 1);
  assert.equal((await list(admin, "invited", theirs[2])).json.count, 1);

  // The same when an account is switched off.
  const off = await createUser({ role: ROLE.USER_MANAGER }), last = address("off");
  assert.equal((await invite(off, { email: last })).status, 200);
  assert.equal((await change(admin, off.uid, { active: false })).status, 200);
  assert.equal((await list(admin, "invited", last)).json.count, 0);
});

test("only someone who is blocked, or waits, can be deleted", async () => {
  const admin = await createUser({ role: ROLE.ADMIN });
  for (const role of [ROLE.VISITOR, ROLE.MANAGER, ROLE.USER_MANAGER, ROLE.ADMIN]) {
    const user = await createUser({ role });
    assert.equal((await remove(admin, user.uid)).status, 409, `role ${role}`);
    assert.ok(await findUser(user.uid));
  }
  for (const values of [{ role: ROLE.BLOCKED }, { role: ROLE.GUEST }, { role: ROLE.MANAGER, active: false }]) {
    const user = await createUser(values);
    assert.equal((await remove(admin, user.uid)).status, 200, JSON.stringify(values));
    assert.equal(await findUser(user.uid), undefined);
  }
});

test("an admin who never chose a password doesn't count as the last one", async () => {
  const others = (await sql`update "user" set active = false where role = ${ROLE.ADMIN} and active returning uid`).map(({ uid }) => uid);
  try {
    const [only, never] = [await createUser({ role: ROLE.ADMIN }), await createUser({ role: ROLE.ADMIN, reset_password: true })];
    for (const values of [{ role: ROLE.VISITOR }, { role: ROLE.BLOCKED }, { active: false }])
      assert.equal((await change(never, only.uid, values)).status, 409, JSON.stringify(values));
    await invite(only, { role: ROLE.ADMIN });
    assert.equal((await change(never, only.uid, { role: ROLE.BLOCKED })).status, 409, "an invitation is no admin either");
    assert.equal((await change(only, never.uid, { role: ROLE.BLOCKED })).status, 200);
    const second = await createUser({ role: ROLE.ADMIN });
    assert.equal((await change(second, only.uid, { role: ROLE.VISITOR })).status, 200);
  } finally {
    await sql`update "user" set active = false where role = ${ROLE.ADMIN}`;
    await sql`update "user" set active = true where uid in ${sql(others)}`;
  }
});

test("each list has the right people, by page and by what is searched for", async () => {
  const manager = await createUser({ role: ROLE.USER_MANAGER });
  const tag = `p${randomUUID().slice(0, 6)}`;
  await sql`insert into "user" ${sql(Array.from({ length: 33 }, (_, i) => ({ uid: randomUUID(), name: `${tag} ${String(i).padStart(2, "0")}`, email: `${tag}-${i}@example.test`, username: `${tag}-user-${i}`, password: "x", role: ROLE.VISITOR, reset_password: false })))}`;
  const [one, two] = [await list(manager, "people", tag), await list(manager, "people", tag, 2)];
  assert.deepEqual([one.json.count, one.json.people.length, two.json.people.length], [33, 30, 3]);
  assert.deepEqual([...one.json.people, ...two.json.people].map(({ name }) => name), Array.from({ length: 33 }, (_, i) => `${tag} ${String(i).padStart(2, "0")}`));
  assert.equal((await list(manager, "people", `${tag}-USER-32`)).json.count, 1, "a username, in capitals");
  assert.equal((await list(manager, "people", "%")).json.count, 0, "not a pattern");

  await createUser({ name: `${tag} old`, role: ROLE.MANAGER, active: false });
  await createUser({ name: `${tag} no`, role: ROLE.BLOCKED });
  await createUser({ name: `${tag} asks`, role: ROLE.GUEST });
  await invite(manager, { name: `${tag} soon` });
  assert.deepEqual((await names(manager, "blocked", tag)).sort(), [`${tag} no`, `${tag} old`]);
  assert.deepEqual(await names(manager, "waiting", tag), [`${tag} asks`]);
  assert.deepEqual(await names(manager, "invited", tag), [`${tag} soon`]);
  assert.equal((await list(manager, "people", tag)).json.count, 33);
  assert.equal((await list(manager, "everyone")).status, 400);

  const admin = await createUser({ role: ROLE.ADMIN });
  const [row] = (await list(manager, "people", admin.email)).json.people;
  assert.equal(row.role, ROLE.ADMIN, "a user manager sees who the admins are");
  assert.deepEqual(Object.keys(row).sort(), ["at", "email", "name", "role", "started", "uid", "username"]);
});

test("last seen is written when someone is here, but not every time", async () => {
  const [admin, user] = [await createUser({ role: ROLE.ADMIN }), await createUser()];
  const seen = async () => (await sql`select last_seen_at, updated_at from "user" where uid = ${user.uid}`)[0];
  const before = await seen();
  assert.equal(before.last_seen_at, null);
  assert.equal((await list(admin, "people", user.email)).json.people[0].at, null);
  const visit = async () => { await get("/api/v1/users/session", { as: user }); await new Promise((r) => setTimeout(r, 150)); return seen(); };
  const first = await visit();
  assert.ok(Date.now() - first.last_seen_at < 5000);
  assert.deepEqual(first.updated_at, before.updated_at, "being here changes nothing about a person");
  assert.deepEqual((await visit()).last_seen_at, first.last_seen_at);
});

test("the menu hears how many people wait, for those who can let them in", async () => {
  await createUser({ role: ROLE.GUEST });
  const waits = async (role) => (await get("/about", { as: await createUser({ role }) })).text.match(/waiting:(\d+)/)?.[1];
  const [{ n }] = await sql`select count(*)::int n from "user" where role = ${ROLE.GUEST} and active`;
  for (const role of [ROLE.USER_MANAGER, ROLE.ADMIN]) assert.equal(await waits(role), String(n));
  for (const role of [ROLE.VISITOR, ROLE.MANAGER]) assert.equal(await waits(role), "0");
});

test("seeing what somebody else sees only ever lowers the role", () => {
  const user = (role) => ({ uid: "u", name: "Ada", role });
  assert.equal(asSeen(user(5), 2).role, 2);
  assert.equal(asSeen(user(4), 3).role, 3);
  assert.equal(asSeen(user(2), 3).role, 2);
  assert.equal(asSeen(user(3), undefined).role, 3);
  assert.equal(asSeen(undefined, 2), undefined);
  assert.equal(asSeen(user(5), 2).name, "Ada");
});

test("every role has a name, a line about it, and the table about roles only grows", () => {
  for (const role of [0, 1, 2, 3, 4, 5]) assert.ok(ROLE_NAMES[role] && ROLE_ABOUT[role], String(role));
  for (const role of [3, 4, 5]) assert.match(FOR_ROLE[role], /^It is for /);
  assert.deepEqual([...MAY].map(({ from }) => from), [...MAY].map(({ from }) => from).sort());
});

test("how long a link still works, in words", () => {
  const now = Date.parse("2026-12-28T12:00:00Z");
  const at = (hours) => new Date(now + hours * 3600_000).toISOString();
  const said = (hours) => linkLasts(at(hours), now);
  assert.deepEqual(said(7 * 24), { text: "Link works for {count, plural, one {# more day} other {# more days}}", values: { count: 7 } });
  assert.equal(said(150).values.count, 6);
  assert.match(said(5).text, /more hour/);
  assert.equal(said(5).values.count, 5);
  assert.equal(said(0.2).values.count, 1);
  assert.equal(said(-1).text, MESSAGE_FOR_ENDED);
});

test("somebody can ask who they are, and only that", async () => {
  const user = await createUser({ role: ROLE.MANAGER, name: "Mia Manager" });
  const me = await get("/api/v1/users/me", { as: user });
  assert.deepEqual([me.status, me.json], [200, { uid: user.uid, name: "Mia Manager", role: ROLE.MANAGER }]);
  assert.equal((await get("/api/v1/users/me")).status, 401);
});
