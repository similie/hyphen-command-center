import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import jwt from "jsonwebtoken";
import { io } from "socket.io-client";
import { createUser, get, mailTo, PASSWORD, patch, post, redis, setConfig, stack, tokenFor } from "./support/app.mjs";

const sockets = [];
after(() => sockets.forEach((s) => s.disconnect()));
beforeEach(() => setConfig({ two_factor_auth: false }));
const watch = (token) =>
  new Promise((resolve) => {
    const socket = io(stack.app, { transports: ["websocket"], forceNew: true, reconnection: false, extraHeaders: { cookie: `e_ses_val=${token}` } });
    sockets.push(socket);
    socket.on("connect", () => resolve(socket)).on("connect_error", () => resolve(socket));
  });
const signIn = async (user) => (await post("/api/v1/users/login", { identifier: user.username, password: PASSWORD })).cookies;
const signOut = (cookies) => post("/api/v1/users/logout", {}, { cookies });
const open = async (token) => (await get("/about", { as: token })).status === 200;
const endedAt = (user) => redis.get(`session-valid-after:${user.uid}`);

test("signing out ends that person's sessions everywhere, and nobody else's", async () => {
  const [user, other] = [await createUser(), await createUser()];
  const here = await signIn(user);
  const [phone, others] = [(await signIn(user)).e_ses_val, (await signIn(other)).e_ses_val];
  const feeds = [await watch(phone), await watch(others)];
  assert.deepEqual(feeds.map((f) => f.connected), [true, true]);

  const res = await signOut(here);
  assert.deepEqual([res.status, res.json], [200, { success: true }]);
  assert.equal(res.cookies.e_ses_val, "");
  assert.deepEqual([await open(here.e_ses_val), await open(phone), await open(others)], [false, false, true]);
  assert.ok(Number(await endedAt(user)) > Date.now() - 5000, "the API reads this");
  for (let i = 0; i < 50 && feeds[0].connected; i++) await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(feeds.map((f) => f.connected), [false, true]);
  assert.equal((await patch(`/api/v1/users/${user.uid}/profile`, { name: "Copied" }, { as: phone })).cookies.e_ses_val, undefined, "a copy can't be renewed");

  assert.ok(await open((await signIn(user)).e_ses_val), "they can sign in again right away");
});

test("a session from before the code was switched on ends too", async () => {
  const user = await createUser();
  const old = tokenFor(user, {}, { code: undefined });
  await setConfig({ two_factor_auth: true });
  assert.equal((await signOut({ e_ses_val: old })).status, 200);
  assert.ok(await endedAt(user));
});

test("only a session that still works can end the others", async () => {
  const user = await createUser();
  const payload = { uid: user.uid, user, code: true };
  const old = (await signIn(user)).e_ses_val;
  await signOut({ e_ses_val: old });
  await new Promise((r) => setTimeout(r, 5));
  const current = (await signIn(user)).e_ses_val;
  const before = await endedAt(user);
  for (const [what, token] of [
    ["none", undefined],
    ["nonsense", "nonsense"],
    ["forged", jwt.sign(payload, "some other secret", { expiresIn: "1h" })],
    ["expired", tokenFor(user, { expiresIn: -10 })],
    ["already ended", old],
  ]) {
    const res = await signOut(token ? { e_ses_val: token } : {});
    assert.equal(res.status, 200, what);
    if (token) assert.equal(res.cookies.e_ses_val, "", `${what}: it is still removed from the browser`);
    assert.equal(await endedAt(user), before, what);
    assert.ok(await open(current), what);
  }
});

test("a session that runs out in one browser leaves the others alone", async () => {
  const user = await createUser();
  const phone = (await signIn(user)).e_ses_val;
  const res = await get("/api/v1/users/tap", { as: tokenFor(user, { expiresIn: "20s" }) });
  assert.deepEqual([res.json, res.cookies.e_ses_val], [{ ok: false }, ""]);
  assert.ok(await open(phone));
});

test("an image or a link can't sign someone out", async () => {
  const user = await createUser();
  const cookies = await signIn(user);
  const res = await get("/api/v1/users/logout", { cookies });
  assert.equal(res.status, 405);
  assert.equal(res.cookies.e_ses_val, undefined);
  for (const from of ["cross-site", "same-site"]) assert.equal((await post("/api/v1/users/logout", {}, { cookies, headers: { "sec-fetch-site": from } })).status, 403);
  assert.ok(await open(cookies.e_ses_val));
});

test("the browser really removes what it was given", async () => {
  // Browsers ignore a Secure cookie on a plain http address, so removing one
  // only works in the way it was set.
  await setConfig({ two_factor_auth: true });
  const user = await createUser();
  const secure = {};
  const removed = [];
  const look = ({ setCookie, cookies }) => {
    for (const line of setCookie) {
      const name = line.split("=")[0];
      if (cookies[name] === "") {
        assert.match(line, /Max-Age=0/, name);
        assert.match(line, /Path=\/(;|$)/, name);
        assert.equal(/; Secure/.test(line), secure[name], name);
        removed.push(name);
      } else secure[name] = /; Secure/.test(line);
    }
  };
  const step = await post("/api/v1/users/login", { identifier: user.username, password: PASSWORD });
  look(step);
  const code = (await mailTo(user.email))[0].body.match(/\b\d{5}\b/)[0];
  const signedIn = await post("/api/v1/users/account/otp/verify", { code }, { cookies: step.cookies });
  // The session and the browser are set here, and the code step is removed.
  look({ ...signedIn, setCookie: signedIn.setCookie.sort((a, b) => /Max-Age=0/.test(a) - /Max-Age=0/.test(b)) });
  look(await signOut(signedIn.cookies));
  assert.deepEqual(removed.sort(), ["e_ses_val", "s-sign-in-step", "s-trusted-browser"]);
});
