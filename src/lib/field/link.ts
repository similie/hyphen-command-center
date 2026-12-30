import { FrameReader, framesOf, MAX_REQUEST } from "./frames.ts";
import type { Nearby, Radio, Connection } from "./radio.ts";

/** What a device says about itself. Older firmware may leave things out. */
export type FieldStatus = Partial<{
  uptime_s: number;
  loop_age_ms: number;
  /** How old everything below is. */
  status_age_ms: number;
  online: boolean;
  network: "cellular" | "wifi" | "none";
  /** 0 to 31. 99 is unknown. */
  signal: number;
  attempts: number;
  radio_off: boolean;
  stored: number;
  sd: boolean;
  time: number;
  battery_ok: boolean;
  battery_v: number;
  battery_pct: number;
  solar_v: number;
}>;
export type FieldPayload = {
  topic: string;
  /** Not sent means that it is kept on the device. */
  sent: boolean;
  /** Only in an answer, not when it just happened. */
  age_s?: number;
  data: Record<string, unknown>;
};
export type FieldInfo = {
  id: string;
  version: string;
  protocol: number;
  reset: string;
  boots: number;
  /** How many phones it remembers, since HyphenOS 0.1.7. */
  phones?: number;
};

/** The device answered no, or it didn't answer. */
export class FieldError extends Error {
  public readonly reason: "closed" | "silent" | "too_long" | (string & {});

  public constructor(reason: FieldError["reason"]) {
    super(reason);
    this.reason = reason;
  }
}

type Message = {
  id?: number;
  ok?: boolean;
  pending?: boolean;
  error?: string;
  data?: unknown;
  ev?: string;
  line?: string;
};
type Asked = {
  done: (data: unknown) => void;
  fail: (error: FieldError) => void;
  waits: () => void;
};
type Fields = { name?: string; arg?: string; on?: boolean; logs?: boolean };

export type LinkLimits = {
  /** For an answer that needs no work. */
  answerMs: number;
  /** For one that waits for the modem, which can take minutes. */
  workMs: number;
};
const LIMITS: LinkLimits = { answerMs: 8_000, workMs: 5 * 60_000 };

/** Reading is safe to do again when an answer got lost. Changing never is. */
const READS = ["ping", "info", "status", "last", "watch"];
/** The main loop does these, one after another. */
const WORK = ["catalog", "devices", "get", "call"];

/** A conversation with one device. It ends when the link does. */
export class Link {
  public onpayload?: (payload: FieldPayload) => void;
  public onlog?: (line: string) => void;
  public onclosed?: () => void;
  private readonly reader = new FrameReader();
  private readonly asked = new Map<number, Asked>();
  private connection?: Connection;
  private closed = false;
  private last = 0;
  private writing: Promise<unknown> = Promise.resolve();
  private working: Promise<unknown> = Promise.resolve();

  private readonly limits: LinkLimits;

  private constructor(limits: LinkLimits) {
    this.limits = limits;
  }

  public static async open(
    radio: Radio,
    device: Pick<Nearby, "id">,
    askCode: () => Promise<string>,
    limits: Partial<LinkLimits> = {},
  ) {
    const link = new Link({ ...LIMITS, ...limits });
    link.connection = await radio.connect(
      device.id,
      { frame: link.hear, closed: link.end },
      askCode,
    );
    if (link.closed) throw new FieldError("closed");
    return link;
  }

  private hear = (frame: Uint8Array) => {
    const read = this.reader.feed(frame);
    // Whoever waits for a lost one finds out by the time.
    if (typeof read === "string") return;
    let message: Message;
    try {
      message = JSON.parse(read.message);
    } catch {
      return;
    }
    if (message?.ev === "payload") {
      return this.onpayload?.(message as unknown as FieldPayload);
    }
    if (message?.ev === "log") return this.onlog?.(message.line ?? "");
    const asked = this.asked.get(message?.id ?? 0);
    if (!asked) return;
    if (message.pending) return asked.waits();
    if (message.ok) asked.done(message.data);
    else asked.fail(new FieldError(message.error ?? "refused"));
  };

  private end = () => {
    if (this.closed) return;
    this.closed = true;
    for (const { fail } of [...this.asked.values()]) {
      fail(new FieldError("closed"));
    }
    this.onclosed?.();
  };

  /** Frames of two messages must not get mixed up. */
  private write(message: string) {
    const frames = framesOf(message, this.connection!.size);
    const written = this.writing.then(async () => {
      for (const frame of frames) {
        if (this.closed) throw new FieldError("closed");
        await this.connection!.write(frame);
      }
    });
    this.writing = written.catch(() => {});
    return written;
  }

  private once(op: string, fields: Fields, onpending?: () => void) {
    if (this.closed) return Promise.reject(new FieldError("closed"));
    const id = ++this.last;
    const message = JSON.stringify({ id, op, ...fields });
    if (new TextEncoder().encode(message).length > MAX_REQUEST) {
      return Promise.reject(new FieldError("too_long"));
    }
    return new Promise<unknown>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout>;
      const settle = (how: () => void) => {
        clearTimeout(timer);
        this.asked.delete(id);
        how();
      };
      const fail = (error: FieldError) => settle(() => reject(error));
      const wait = (ms: number) => {
        clearTimeout(timer);
        timer = setTimeout(() => fail(new FieldError("silent")), ms);
      };
      this.asked.set(id, {
        done: (data) => settle(() => resolve(data)),
        fail,
        waits: () => {
          wait(this.limits.workMs);
          onpending?.();
        },
      });
      wait(this.limits.answerMs);
      this.write(message).catch(() => fail(new FieldError("closed")));
    });
  }

  /** `onpending` is called when the device is busy and answers later. */
  public async ask<T = unknown>(
    op: string,
    fields: Fields = {},
    onpending?: () => void,
  ): Promise<T> {
    if (WORK.includes(op)) {
      // It keeps four at most. One at a time also keeps them in order.
      const answer = this.working.then(() => this.once(op, fields, onpending));
      this.working = answer.catch(() => {});
      return answer as Promise<T>;
    }
    return this.once(op, fields).catch((error: FieldError) => {
      if (error.reason !== "silent" || !READS.includes(op)) throw error;
      return this.once(op, fields);
    }) as Promise<T>;
  }

  public status = () => this.ask<FieldStatus>("status");
  public info = () => this.ask<FieldInfo>("info");
  /** Nothing when it has not measured since it started. */
  public latest = () => this.ask<FieldPayload | undefined>("last");
  public watch = (on: boolean, logs = false) => this.ask("watch", { on, logs });
  /** What the function returned. The device says more: its name, the request and the device. */
  public call = async (name: string, arg = "", onpending?: () => void) =>
    (await this.ask<{ value?: unknown } | undefined>("call", { name, arg }, onpending))?.value;

  /** Says goodbye, so the device switches Bluetooth off. */
  public async leave() {
    if (this.closed) return;
    await this.once("bye", {}).catch(() => {});
    await this.connection?.close().catch(() => {});
    this.end();
  }
}
