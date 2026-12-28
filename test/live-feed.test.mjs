import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Queue } from "bullmq";
import { io } from "socket.io-client";
import { ROLE, createUser, get, stack, tokenFor } from "./support/app.mjs";

const queues = [];
/** Puts a message where the API service puts them. */
const fromApi = async (name, data) => {
  const queue = new Queue(name, { connection: { url: stack.redis } });
  queues.push(queue);
  await queue.add(name, data);
};
const sockets = [];
after(async () => {
  sockets.forEach((s) => s.disconnect());
  await Promise.all(queues.map((q) => q.close()));
});
// The first page view starts the workers that read those messages.
await get("/signin");

const connect = (token, transports = ["websocket"]) =>
  new Promise((resolve) => {
    const socket = io(stack.app, {
      transports,
      forceNew: true,
      extraHeaders: token ? { cookie: `e_ses_val=${encodeURIComponent(token)}` } : {},
    });
    sockets.push(socket);
    const got = [];
    socket.onAny((topic, data) => got.push({ topic, data }));
    socket.on("connect", () => resolve({ socket, got, connected: true }));
    socket.on("connect_error", (e) => resolve({ socket, got, connected: false, reason: e.message }));
  });
const wait = async (check, ms = 5000) => {
  const end = Date.now() + ms;
  while (Date.now() < end && !check()) await new Promise((r) => setTimeout(r, 30));
  return check();
};
const as = async (role) => tokenFor(await createUser({ role }));

test("the live feed needs a session", async () => {
  const user = await createUser({ role: ROLE.ADMIN });
  const watcher = await connect(tokenFor(user));
  const strangers = [];
  for (const token of [undefined, "nonsense", tokenFor(user, { expiresIn: -10 }), await as(ROLE.GUEST), await as(ROLE.BLOCKED)])
    for (const transports of [["websocket"], ["polling"]]) strangers.push(await connect(token, transports));

  const identity = randomUUID();
  await fromApi("mqtt-message", { topic: `Hy/Post/${identity}`, message: "secret reading", device: { identity } });
  assert.ok(await wait(() => watcher.got.some((m) => m.topic === `device/${identity}`)), "an admin gets the message");
  assert.deepEqual(strangers.map((s) => s.connected), strangers.map(() => false));
  assert.deepEqual(strangers.flatMap((s) => s.got), []);
});

test("a visitor follows readings, but not configuration or forwarder replies", async () => {
  const [visitor, manager] = [await connect(await as(ROLE.VISITOR)), await connect(await as(ROLE.MANAGER))];
  assert.ok(visitor.connected && manager.connected);
  const identity = randomUUID();
  await fromApi("processed-pending-config", { identity, actionType: "Function", actionName: "setApn", data: "config-secret" });
  await fromApi("process-device-forward-artifacts", { ctx: { artifacts: { reply: "forwarder-secret" } }, fwd: { id: identity } });
  await fromApi("mqtt-message", { topic: `Hy/Post/${identity}`, message: "a reading", device: { identity } });

  const topics = (who) => who.got.map((m) => m.topic).filter((t) => t.includes(identity)).sort();
  assert.ok(await wait(() => topics(manager).length === 4 && topics(visitor).length === 1), JSON.stringify([topics(manager), topics(visitor)]));
  assert.deepEqual(topics(visitor), [`device/${identity}`]);
  assert.deepEqual(topics(manager), [
    `device/${identity}`,
    `devices/config/${identity}`,
    `devices/config/${identity}/Function/setApn`,
    `forwarder/${identity}/artifacts`,
  ]);
});

test("the live feed stops when the session does", async () => {
  const user = await createUser({ role: ROLE.MANAGER });
  const viewer = await connect(tokenFor(user, { expiresIn: 2 }));
  assert.ok(viewer.connected);
  assert.ok(await wait(() => !viewer.socket.connected, 4000), "it is still open");
});

test("a visitor doesn't see the commands that managers send to a device", async () => {
  const [visitor, manager] = [await connect(await as(ROLE.VISITOR)), await connect(await as(ROLE.MANAGER))];
  const identity = randomUUID();
  const commands = [`Hy/Post/Function/${identity}/setWifi/1`, `Hy/Post/Function/Result/${identity}`, `Hy/Post/Variable/${identity}/pin/2`];
  for (const topic of [...commands, `Hy/Post/Reading/${identity}`]) await fromApi("mqtt-message", { topic, message: "value", device: { identity } });
  const seen = (who, event) => who.got.filter((m) => m.topic === event && m.data.device?.identity === identity).map((m) => m.data.topic).sort();
  for (const event of ["firehose", "devices", `device/${identity}`]) {
    assert.ok(await wait(() => seen(manager, event).length === 4 && seen(visitor, event).length), `${event} ${seen(manager, event)}`);
    assert.deepEqual(seen(visitor, event), [`Hy/Post/Reading/${identity}`], event);
  }
});
