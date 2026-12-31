import assert from "node:assert/strict";
import { test } from "node:test";
import { isThere, listen, openSoon, restart, whenBack } from "../src/lib/serial.ts";

const soon = () => new Promise((resolve) => setTimeout(resolve, 5));
const nothing = async () => {};
const bytes = (text) => new TextEncoder().encode(text);

/** An ESP32 behind the usual two transistors: RTS alone holds it in reset, DTR alone pulls the pin for new firmware. */
class Board {
  readable = null;
  opened = 0;
  dtr = true;
  rts = true;
  inReset = false;
  runs = "the program that writes";
  constructor(ids = { usbVendorId: 1, usbProductId: 2 }) {
    this.ids = ids;
  }
  getInfo = () => this.ids;
  stream = () =>
    (this.readable = new ReadableStream({
      start: (controller) => void (this.says = controller),
      cancel: () => void (this.readable = null),
    }));
  open = async () => {
    this.opened++;
    this.stream();
  };
  close = async () => void (this.readable = null);
  setSignals = async ({ dataTerminalReady: dtr = this.dtr, requestToSend: rts = this.rts }) => {
    Object.assign(this, { dtr, rts });
    const reset = rts && !dtr;
    if (this.inReset && !reset) this.runs = dtr && !rts ? "waiting for firmware" : "its firmware";
    this.inReset = reset;
  };
  noise = (name, next) => {
    const { says } = this;
    this.readable = null;
    if (next) this.stream();
    says.error(Object.assign(new Error(name), { name }));
  };
}
const hears = (board) => {
  const heard = [];
  const listening = listen(board, (part) => heard.push(new TextDecoder().decode(part)));
  return { heard, listening };
};

test("a restart starts the firmware, however the lines were before", async () => {
  for (const [dtr, rts] of [[true, true], [false, false], [true, false], [false, true]]) {
    const board = Object.assign(new Board(), { dtr, rts });
    let held;
    await restart(board, async () => void (held = board.inReset));
    assert.deepEqual([held, board.inReset, board.runs], [true, false, "its firmware"], `${dtr} ${rts}`);
  }
});

test("noise on the line, as while a board restarts, doesn't end the reading", async () => {
  const board = new Board();
  await board.open();
  const { heard, listening } = hears(board);
  board.says.enqueue(bytes("before"));
  await soon();
  for (const name of ["BreakError", "FramingError"]) {
    board.noise(name, true);
    await soon();
  }
  board.says.enqueue(bytes("after"));
  await soon();
  assert.deepEqual(heard, ["before", "after"]);
  await listening.stop();
  assert.equal(await listening.ended, false, "somebody stopped it, the board didn't go away");
});

test("a pulled cable is told apart from noise", async () => {
  const board = new Board();
  await board.open();
  const { listening } = hears(board);
  board.noise("NetworkError", false);
  assert.equal(await listening.ended, true);
});

test("the same kind of board is noticed when it is back, until nobody waits any more", async () => {
  const ports = new EventTarget();
  const plug = (board) => {
    const event = new Event("connect");
    Object.defineProperty(event, "target", { value: board });
    ports.dispatchEvent(event);
  };
  const back = [];
  const stop = whenBack(new Board(), ports, (port) => back.push(port));
  const same = new Board();
  plug(new Board({ usbVendorId: 9, usbProductId: 9 }));
  plug(same);
  assert.deepEqual(back, [same]);
  stop();
  plug(new Board());
  assert.equal(back.length, 1);
});

test("a port that isn't ready is tried again, and not for ever", async () => {
  const board = new Board();
  let left = 2;
  const open = board.open;
  board.open = async () => {
    if (left-- > 0) throw new Error("busy");
    return open();
  };
  await openSoon(board, 115200, 6, nothing);
  assert.equal(board.opened, 1);
  left = 9;
  await assert.rejects(openSoon(board, 115200, 3, nothing), /busy/);
  assert.equal(left, 6);
});

test("whether a board is there, in browsers that say it and in others", async () => {
  const board = new Board();
  const ports = (list) => ({ getPorts: async () => list });
  assert.equal(await isThere(board, ports([board])), true);
  assert.equal(await isThere(board, ports([])), false);
  assert.equal(await isThere(Object.assign(new Board(), { connected: false }), ports([board])), false);
});
