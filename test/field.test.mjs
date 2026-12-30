// The Bluetooth conversation with a device, against one that isn't there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { codeFor, nameOf, nonceIn } from "../src/lib/field/pairing.ts";
import { FrameReader, framesOf } from "../src/lib/field/frames.ts";
import { bluetooth, FROM_DEVICE, SERVICE } from "../src/lib/field/bluetooth.ts";
import { Link } from "../src/lib/field/link.ts";
import { PracticeDevice } from "../src/lib/field/practice.ts";

const VECTORS = [
  ["e32cf5c4c2320d5d3e62de8f394eabb18da9c5ea3966b036264af0146e3b1a6b", "13d0d1cd429e4ba9", "022744"],
  ["04668eed31164fa81c9a0bf40810328dd6127b63ad1d4f97d18803de7a9aaa83", "f453721aaead12c1", "527369"],
  ["e32cf5c4c2320d5d3e62de8f394eabb18da9c5ea3966b036264af0146e3b1a6b", "13d0d1cd429e4ba9", "022744"],
];
const KEY = new Uint8Array(32).fill(7);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const device = (about = {}, limits) =>
  new PracticeDevice({ identity: "e00fce681a2b3c4d5e6f7a8b", bleKey: KEY, status: { online: true, signal: 19, stored: 0 }, ...about }, limits);
const nearby = (radio) => new Promise((found) => radio.scan(found));
/** Finds it, works the code out and connects, as the app does. */
const pair = async (radio, { key = KEY, limits, code } = {}) => {
  const one = await nearby(radio);
  return Link.open(radio, one, async () => code ?? codeFor(key, one.nonce), { answerMs: 60, workMs: 400, ...limits });
};
const reason = (expected) => (error) => (assert.equal(error.reason, expected), true);

test("the code is what the device works out", async () => {
  for (let i = 0; i < 200; i++) {
    const [key, nonce] = [randomBytes(32), randomBytes(8)];
    const digest = createHmac("sha256", key).update(nonce).digest();
    assert.equal(await codeFor(key, nonce), String(digest.readBigUInt64BE(0) % 1000000n).padStart(6, "0"));
  }
  // From tools/ble/pairing.py in HyphenOS, with a made-up key. One starts with a zero.
  for (const [key, nonce, code] of VECTORS) assert.equal(await codeFor(Buffer.from(key, "hex"), Buffer.from(nonce, "hex")), code);
});

test("only our own devices have a nonce", () => {
  const nonce = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(nonceIn(0xffff, nonce), nonce);
  assert.equal(nonceIn(0x004c, nonce), undefined);
  assert.equal(nonceIn(0xffff, nonce.subarray(1)), undefined);
  assert.equal(nameOf("e00fce681a2b3c4d5e6f7a8b"), "Hyphen 6f7a8b");
});

test("messages of every length come through, in any size of frame", () => {
  for (const size of [2, 20, 182, 244, 500]) {
    const reader = new FrameReader();
    for (let length = 0; length < 700; length += size < 20 ? 13 : 1) {
      const message = "é°²x".repeat(length).slice(0, length);
      const frames = framesOf(message, size);
      const read = frames.map((frame) => (assert.ok(frame.length <= Math.min(size, 244)), reader.feed(frame)));
      assert.deepEqual(read.pop(), { message });
      assert.ok(read.every((r) => r === "more"));
    }
  }
});

test("a message with a gap is dropped, and the next one is fine", () => {
  const reader = new FrameReader(100);
  const [a, , c] = framesOf("x".repeat(50), 20);
  assert.equal(reader.feed(a), "more");
  assert.equal(reader.feed(c), "lost");
  assert.equal(reader.feed(c), "lost", "the rest of it");
  assert.equal(reader.feed(new Uint8Array()), "lost");
  assert.deepEqual(reader.feed(framesOf("fine", 20)[0]), { message: "fine" });
  assert.ok(framesOf("x".repeat(200), 20).map((f) => reader.feed(f)).includes("lost"), "too long");
});

test("finding, pairing, reading and leaving", async () => {
  const radio = device({ last: { topic: "Hy/Post/Black", sent: true, data: { payload: { dist: 173 } } } });
  let found = 0;
  await radio.scan(() => found++);
  await wait(5);
  assert.equal(found, 0, "Bluetooth is off until someone holds the button");
  radio.holdButton();
  const link = await pair(radio);
  assert.equal((await link.info()).id, "e00fce681a2b3c4d5e6f7a8b");
  assert.equal((await link.status()).signal, 19);
  assert.equal((await link.latest()).data.payload.dist, 173);
  const heard = [];
  link.onpayload = (payload) => heard.push(payload.data.payload.dist);
  link.onlog = (line) => heard.push(line);
  await link.watch(true, true);
  radio.measure({ topic: "Hy/Post/Black", sent: false, data: { payload: { dist: 180 } } });
  radio.log("HEARTBEAT ok");
  assert.deepEqual(heard, [180, "HEARTBEAT ok"]);
  let closed = 0;
  link.onclosed = () => closed++;
  await link.leave();
  assert.deepEqual([closed, radio.open], [1, false], "it is off again");
  await assert.rejects(link.status(), reason("closed"));
});

test("a wrong code is refused, and after three the device is off", async () => {
  const radio = device();
  radio.holdButton();
  for (let i = 0; i < 3; i++) await assert.rejects(pair(radio, { key: new Uint8Array(32) }), /Wrong code/);
  assert.equal(radio.open, false);
});

test("an earlier code doesn't work again", async () => {
  const radio = device();
  radio.holdButton();
  const code = await codeFor(KEY, (await nearby(radio)).nonce);
  const link = await pair(radio);
  radio.drop();
  await assert.rejects(link.status(), reason("closed"));
  await assert.rejects(pair(radio, { code }), /Wrong code/);
  assert.equal((await (await pair(radio)).status()).online, true, "a new one does");
  radio.switchOff();
});

test("the device lets go of a phone that doesn't pair, and switches itself off", async () => {
  const slow = device({}, { pairMs: 20, windowMs: 200 });
  slow.holdButton();
  const one = await nearby(slow);
  await assert.rejects(Link.open(slow, one, async () => (await wait(60), codeFor(KEY, one.nonce))), /Not connected/);
  assert.equal(slow.open, true);
  await wait(200);
  assert.equal(slow.open, false, "nobody came");

  const quiet = device({}, { idleMs: 40 });
  quiet.holdButton();
  const link = await pair(quiet);
  for (let i = 0; i < 4; i++) (await wait(20), await link.ask("ping"));
  assert.equal(quiet.open, true, "talking keeps it on");
  await wait(80);
  assert.equal(quiet.open, false);
  await assert.rejects(link.status(), reason("closed"));
});

test("work waits for the main loop, while the rest is answered", async () => {
  const called = [];
  const radio = device({ functions: { setPublicationInterval: (arg) => (called.push(arg), +arg >= 1 && +arg <= 15 ? 1 : 0) } });
  radio.busyMs = 120;
  radio.holdButton();
  const link = await pair(radio);
  let pending = 0;
  const work = ["5", "99", "7", "8", "9", "10"].map((arg) => link.call("setPublicationInterval", arg, () => pending++));
  assert.equal((await link.status()).online, true);
  assert.deepEqual(called, [], "still busy");
  assert.deepEqual(await Promise.all(work), [1, 0, 1, 1, 1, 1], "six in a row, and never too many at once");
  assert.deepEqual(called, ["5", "99", "7", "8", "9", "10"]);
  assert.equal(pending, 6);
  // As SubscriptionManager::buildRegistryPayload in HyphenOS writes it.
  assert.deepEqual(await link.ask("catalog"), {
    id: "e00fce681a2b3c4d5e6f7a8b", functions: ["setPublicationInterval"], variables: [], functionCount: 1, variableCount: 0,
  });
  await assert.rejects(link.call("nothing"), reason("not_found"));
  await assert.rejects(link.call("a/b"), reason("bad_name"));
  await assert.rejects(link.call("setWifi", "x".repeat(3000)), reason("too_long"));
  assert.equal((await link.status()).online, true, "one refusal stops nothing");
  radio.switchOff();
});

test("a lost answer is asked for again, but a change is never done twice", async () => {
  let done = 0;
  const radio = device({ functions: { reboot: () => ++done } });
  radio.holdButton();
  const link = await pair(radio);
  let lose = 1;
  radio.lose = () => lose-- > 0;
  assert.equal((await link.status()).online, true);
  // Both the "pending" and the answer.
  lose = 2;
  await assert.rejects(link.call("reboot"), reason("silent"));
  assert.equal(done, 1);
  radio.switchOff();
});

test("a device that goes away ends what was asked", async () => {
  const radio = device({ functions: { reboot: () => 1 } });
  radio.busyMs = 200;
  radio.holdButton();
  const link = await pair(radio);
  const asked = link.call("reboot");
  setTimeout(() => radio.drop(), 20);
  await assert.rejects(asked, reason("closed"));
  radio.switchOff();
});

/** The Bluetooth plugin of a phone, with the practice device behind it. */
const pluginFor = (radio, { code, mtu = 185, on = true } = {}) => {
  const view = (bytes) => new DataView(Uint8Array.from([0, 0, ...bytes]).buffer, 2);
  let stop, link, closed, nonce;
  const log = [];
  return {
    log,
    initialize: async (options) => void log.push(options),
    isEnabled: async () => on,
    requestLEScan: async ({ services }, found) => {
      log.push(services);
      // Some phones first report a device without its name.
      found({ device: { deviceId: "AA" }, rssi: -60 });
      found({ device: { deviceId: "BB" }, localName: "Speaker", manufacturerData: { 76: view(new Uint8Array(8)) } });
      stop = await radio.scan((one) => found({ device: { deviceId: one.id }, localName: one.name, rssi: -51, manufacturerData: { 65535: view((nonce = one.nonce)) } }));
    },
    stopLEScan: () => stop(),
    connect: async (_id, onClosed) => void (closed = onClosed),
    startNotifications: async (id, service, characteristic, heard) => {
      log.push(characteristic);
      const used = nonce;
      link = await radio.connect(id, { frame: (frame) => heard(view(frame)), closed }, async () => code ?? codeFor(KEY, used));
    },
    getMtu: async () => mtu,
    write: (_id, _service, _characteristic, value) => link.write(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)),
    disconnect: async () => (log.push("disconnected"), link?.close()),
  };
};

test("the same conversation through the Bluetooth of a phone", async () => {
  const radio = device({ functions: { setPublicationInterval: () => 1 } });
  radio.holdButton();
  const client = pluginFor(radio);
  const phone = bluetooth(client);
  const one = await nearby(phone);
  assert.deepEqual([one.name, one.strength, one.nonce.length], ["Hyphen 6f7a8b", -51, 8]);
  const link = await Link.open(phone, one, async () => assert.fail("the phone asks itself"), { answerMs: 200 });
  assert.deepEqual(client.log.slice(0, 3), [{ androidNeverForLocation: true }, [SERVICE], FROM_DEVICE]);
  assert.equal((await link.status()).signal, 19);
  assert.equal(await link.call("setPublicationInterval", "5"), 1);
  // As SubscriptionManager::runFunction in HyphenConnect writes it.
  assert.deepEqual(await link.ask("call", { name: "setPublicationInterval", arg: "5" }), {
    value: 1, key: "setPublicationInterval", id: "e00fce681a2b3c4d5e6f7a8b", request: "ble",
  });
  await link.leave();
  assert.equal(radio.open, false);
});

test("a phone with small frames, and one that gives the wrong code", async () => {
  const radio = device({ variables: { long: "°".repeat(500) } });
  radio.holdButton();
  const small = bluetooth(pluginFor(radio, { mtu: 23 }));
  const link = await Link.open(small, await nearby(small), async () => "", { answerMs: 200 });
  assert.equal((await link.ask("get", { name: "long" })).value, "°".repeat(500));
  radio.drop();
  const client = pluginFor(radio, { code: "000000" });
  const wrong = bluetooth(client);
  await assert.rejects(Link.open(wrong, await nearby(wrong), async () => ""), /Wrong code/);
  assert.equal(client.log.at(-1), "disconnected", "it lets go of the device");
  await assert.rejects(bluetooth(pluginFor(radio, { on: false })).scan(() => {}), { reason: "bluetooth_off" });
  radio.switchOff();
});
