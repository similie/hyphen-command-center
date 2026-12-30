import { FrameReader, framesOf, MAX_REQUEST } from "./frames.ts";
import type { FieldPayload, FieldStatus } from "./link.ts";
import { codeFor, nameOf } from "./pairing.ts";
import type { Connection, Heard, Nearby, Radio } from "./radio.ts";

/**
 * A device that isn't there. It answers as HyphenOS does, with the same limits,
 * to learn the app with and to build it against. It follows docs/bluetooth.md,
 * blue.cpp and ble_protocol.h in HyphenOS.
 */
export const DEVICE_LIMITS = {
  /** After the button, when no phone pairs. */
  windowMs: 5 * 60_000,
  /** Connected without the code. */
  pairMs: 30_000,
  /** Paired and silent. */
  idleMs: 10 * 60_000,
  wrongCodes: 3,
  waiting: 4,
};
type Limits = typeof DEVICE_LIMITS;
type Work = { id: number; op: string; name: string; arg: string };

export type Practice = {
  identity: string;
  bleKey: Uint8Array;
  version?: string;
  status: FieldStatus;
  /** What it measured last. */
  last?: Omit<FieldPayload, "age_s">;
  sensors?: unknown[];
  variables?: Record<string, unknown>;
  /** What each function answers. */
  functions?: Record<string, (arg: string) => unknown>;
};

export class PracticeDevice implements Radio {
  public frameSize = 182;
  /** How long the main loop is busy with something else. */
  public busyMs = 0;
  /** Return true to lose a frame on its way to the phone. */
  public lose?: (frame: Uint8Array) => boolean;
  private readonly limits: Limits;
  private readonly scanners = new Set<(one: Nearby) => void>();
  private readonly started = Date.now();
  private nonce = new Uint8Array(8);
  private heard?: Heard;
  private paired = false;
  private wrong = 0;
  private watching = { payloads: false, logs: false };
  private reader = new FrameReader(MAX_REQUEST);
  private work: Work[] = [];
  private working = false;
  private timers: Record<string, ReturnType<typeof setTimeout>> = {};
  public open = false;

  public readonly about: Practice;

  public constructor(about: Practice, limits: Partial<Limits> = {}) {
    this.about = about;
    this.limits = { ...DEVICE_LIMITS, ...limits };
  }

  // ------------------------------------------------------------ the device
  /** Someone held the button for three seconds. */
  public holdButton() {
    if (this.open) return this.switchOff();
    this.open = true;
    this.wrong = 0;
    this.openWindow();
    this.offer();
  }

  private openWindow() {
    this.after("window", this.limits.windowMs, () => this.switchOff());
  }

  private after(name: string, ms: number, what: () => void) {
    clearTimeout(this.timers[name]);
    this.timers[name] = setTimeout(what, ms);
  }

  /** Every connection has a new nonce, and so a new code. */
  private offer() {
    this.nonce = crypto.getRandomValues(new Uint8Array(8));
    for (const found of this.scanners) found(this.advert());
  }

  private advert = (): Nearby => ({
    id: `practice-${this.about.identity}`,
    name: nameOf(this.about.identity),
    nonce: this.nonce.slice(),
  });

  public switchOff() {
    this.open = false;
    this.drop();
    for (const timer of Object.values(this.timers)) clearTimeout(timer);
  }

  /** The link breaks. The device goes on, and can be found again. */
  public drop() {
    const { heard, paired } = this;
    this.heard = undefined;
    this.paired = false;
    this.watching = { payloads: false, logs: false };
    this.work = [];
    this.reader.reset();
    clearTimeout(this.timers.pair);
    clearTimeout(this.timers.idle);
    if (!heard) return;
    heard.closed();
    if (!this.open) return;
    if (paired) this.openWindow();
    this.offer();
  }

  /** It measured something. */
  public measure(last: Omit<FieldPayload, "age_s">) {
    this.about.last = last;
    if (this.watching.payloads) this.say({ ev: "payload", ...last });
  }

  public log(line: string) {
    if (this.watching.logs) this.say({ ev: "log", line });
  }

  private say(message: unknown) {
    for (const frame of framesOf(JSON.stringify(message), this.frameSize)) {
      if (!this.lose?.(frame)) this.heard?.frame(frame);
    }
  }

  private answer(id: number, data?: unknown) {
    this.say({ id, ok: true, ...(data !== undefined && { data }) });
  }
  private refuse(id: number, error: string) {
    this.say({ id, ok: false, error });
  }

  private hear(frame: Uint8Array) {
    if (!this.paired) return;
    const read = this.reader.feed(frame);
    if (read === "more") return;
    if (read === "lost") return this.refuse(0, "bad_frame");
    this.stayOpen();
    let request: Record<string, unknown>;
    try {
      request = JSON.parse(read.message);
    } catch {
      return this.refuse(0, "bad_json");
    }
    this.handle(request);
  }

  private stayOpen() {
    this.after("idle", this.limits.idleMs, () => this.switchOff());
  }

  private handle(request: Record<string, unknown>) {
    const id = Number(request.id) || 0;
    const op = String(request.op ?? "");
    const [name, arg] = [String(request.name ?? ""), String(request.arg ?? "")];
    const { identity, status, last, version = "0.1.2" } = this.about;
    switch (op) {
      case "ping":
        return this.answer(id);
      case "info":
        return this.answer(id, {
          id: identity,
          version,
          protocol: 1,
          reset: "POWERON",
          boots: 1,
        });
      case "status":
        return this.answer(id, {
          uptime_s: Math.floor((Date.now() - this.started) / 1000),
          loop_age_ms: 40,
          status_age_ms: 900,
          ...status,
        });
      case "last":
        return this.answer(id, last && { ...last, age_s: 5 });
      case "watch": {
        const on = request.on === true;
        this.watching = { payloads: on, logs: on && request.logs === true };
        return this.answer(id);
      }
      case "bye":
        this.answer(id);
        return this.switchOff();
      case "get":
      case "call":
        if (!name || name.includes("/")) return this.refuse(id, "bad_name");
      // falls through
      case "catalog":
      case "devices":
        this.say({ id, pending: true });
        if (this.work.length >= this.limits.waiting) {
          return this.refuse(id, "busy");
        }
        this.work.push({ id, op, name, arg });
        return void this.loop();
      default:
        return this.refuse(id, "unknown_op");
    }
  }

  /** The main loop takes one at a time, when it is free. */
  private async loop() {
    if (this.working) return;
    this.working = true;
    while (this.work.length) {
      await new Promise((done) => setTimeout(done, this.busyMs));
      const next = this.work.shift();
      if (next) this.execute(next);
    }
    this.working = false;
  }

  private execute({ id, op, name, arg }: Work) {
    const { variables = {}, functions = {}, sensors = [] } = this.about;
    if (op === "devices") return this.answer(id, sensors);
    if (op === "catalog") {
      const [calls, reads] = [Object.keys(functions), Object.keys(variables)];
      return this.answer(id, {
        id: this.about.identity,
        functions: calls,
        variables: reads,
        functionCount: calls.length,
        variableCount: reads.length,
      });
    }
    const known = op === "get" ? variables : functions;
    if (!Object.hasOwn(known, name)) return this.refuse(id, "not_found");
    // As a real device does, over Bluetooth and to the cloud.
    this.answer(id, {
      value: op === "get" ? variables[name] : functions[name](arg),
      key: name,
      id: this.about.identity,
      request: "ble",
    });
  }

  // ------------------------------------------------------------- the phone
  public scan = async (found: (one: Nearby) => void) => {
    this.scanners.add(found);
    if (this.open && !this.heard) found(this.advert());
    return async () => void this.scanners.delete(found);
  };

  public connect = async (
    _id: string,
    heard: Heard,
    askCode: () => Promise<string>,
  ): Promise<Connection> => {
    if (!this.open || this.heard) throw new Error("Not found");
    this.heard = heard;
    this.after("pair", this.limits.pairMs, () => this.drop());
    const right = await codeFor(this.about.bleKey, this.nonce);
    const typed = await askCode().catch(() => "");
    // It may have dropped this phone while someone was typing.
    if (this.heard !== heard) throw new Error("Not connected");
    if (typed !== right) {
      this.wrong += 1;
      if (this.wrong >= this.limits.wrongCodes) this.switchOff();
      else this.drop();
      throw new Error("Wrong code");
    }
    this.wrong = 0;
    this.paired = true;
    clearTimeout(this.timers.pair);
    clearTimeout(this.timers.window);
    this.stayOpen();
    return {
      size: this.frameSize,
      write: async (frame) => {
        if (this.heard !== heard) throw new Error("Not connected");
        // Not in the same moment, as with a real one.
        await Promise.resolve();
        this.hear(frame.slice());
      },
      close: async () => {
        if (this.heard === heard) this.drop();
      },
    };
  };
}
