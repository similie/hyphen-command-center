import { t } from "$lib/i18n";
import type { ICommandDescription } from "$lib/api/ellipsies/types";
import { describe, inWords } from "$lib/commands";
import { nearest, withOffset, type Carried } from "$lib/field/bag";
import { checkDevice } from "$lib/field/check";
import { functionsOf, isRefused, nameInWords } from "$lib/field/functions";
import {
  FieldError,
  Link,
  type FieldInfo,
  type FieldPayload,
  type FieldStatus,
} from "$lib/field/link";
import { codeFor } from "$lib/field/pairing";
import type { Nearby } from "$lib/field/radio";
import {
  finishVisit,
  noteCall,
  noteOffset,
  offsetFrom,
  startVisit,
  type OpenVisit,
} from "$lib/field/visit";
import { adjustablesOf, type Adjustable } from "$lib/highlights";
import type { Account, Draft } from "./account.svelte";
import { bytesOf, practiceKit, realKit } from "./kit";
import { shelf } from "./shelf";

export type Screen =
  | "find"
  | "pair"
  | "check"
  | "level"
  | "log"
  | "change"
  | "leave"
  | "lost";
type Heard = Nearby & { at: number };
type LogLine = { at: number; line: string };

/** Bluetooth itself gives up on a pairing after this long. */
export const PAIR_SECONDS = 30;
const REFRESH = 10_000;
/** The device closes a quiet link after ten minutes. A forgotten phone lets it. */
const NOBODY_HERE = 5 * 60_000;
/** A device that wasn't heard for this long has switched Bluetooth off. */
const GONE = 20_000;
const LINES = 300;

/** Somebody next to one device, from finding it until they leave. */
export class FieldVisit {
  public screen = $state<Screen>("find");
  public practicing = $state(false);
  private heard = $state.raw<Heard[]>([]);
  public now = $state(Date.now());
  public scanProblem = $state("");
  /** The name of a device whose visit was just saved. */
  public saved = $state("");

  public device = $state.raw<Carried>();
  private near = $state.raw<Nearby>();
  /**
   * The nonce of a connection that failed. The phone remembers it and tells it
   * once more, before it hears the new one. A device it never reached keeps it.
   */
  private tried = { nonce: "", until: 0 };
  public code = $state("");
  public connecting = $state(false);
  public until = $state(0);
  public pairProblem = $state("");
  /** A real phone asks for the code itself. For practice this app does it. */
  public asking = $state(false);
  private answerCode?: (code: string) => void;
  /** The devices that remember this phone, so that nobody types a code again. */
  private known = $state.raw<string[]>([]);
  public knows = $derived(
    !this.practicing &&
      !!this.device &&
      this.known.includes(this.device.device.id),
  );

  public link = $state.raw<Link>();
  public status = $state.raw<FieldStatus>({});
  public info = $state.raw<FieldInfo>();
  public latest = $state.raw<FieldPayload>();
  public measuredAt = $state(0);
  public hasAnswered = $state(false);
  private lastAt = 0;
  public lines = $state.raw<LogLine[]>([]);
  public paused = $state(false);
  public catalog = $state.raw<unknown>();
  public open = $state.raw<OpenVisit>();
  public note = $state("");

  private readonly account: Account;
  private stop?: () => Promise<void>;
  private looking = 0;
  private touched = Date.now();

  public constructor(account: Account) {
    this.account = account;
    void shelf.get<string[]>("known").then((known) => (this.known = known ?? []));
    setInterval(() => (this.now = Date.now()), 1000);
    setInterval(() => this.poll(), REFRESH);
    for (const kind of ["pointerdown", "keydown"]) {
      addEventListener(kind, () => (this.touched = Date.now()), { passive: true });
    }
  }

  public kit = $derived.by(() => {
    if (this.practicing) return practiceKit();
    const { bag, keys } = this.account;
    return bag && realKit(bag, keys);
  });

  // ------------------------------------------------------------------ find
  public found = $derived(
    nearest(
      this.heard.filter(
        ({ at }) => this.kit?.pretend || this.now - at < GONE,
      ),
    ),
  );

  public async look() {
    await this.stopLooking();
    this.scanProblem = "";
    const { kit } = this;
    if (!kit?.radio) return;
    const mine = this.looking;
    try {
      const stop = await kit.radio.scan((one) => {
        if (mine !== this.looking) return;
        const { nonce, until } = this.tried;
        if (String(one.nonce) === nonce && Date.now() < until) return;
        const others = this.heard.filter(({ name }) => name !== one.name);
        this.heard = [...others, { ...one, at: Date.now() }];
        if (this.screen === "pair" && one.name === this.near?.name) void this.offer(one);
      });
      if (mine !== this.looking) return void stop();
      this.stop = stop;
    } catch (error) {
      console.error("Looking for devices failed:", error);
      this.scanProblem =
        error instanceof FieldError && error.reason === "bluetooth_off"
          ? t("Bluetooth is off. Switch it on in the settings of this phone.")
          : t("This app may not use Bluetooth. Allow it in the settings of this phone.");
    }
  }

  private async stopLooking() {
    this.looking += 1;
    const { stop } = this;
    this.stop = undefined;
    this.heard = [];
    await stop?.().catch(() => {});
  }

  public async practise(on: boolean) {
    this.reset();
    this.practicing = on;
    await this.look();
  }

  // ------------------------------------------------------------------ pair
  public async choose(device: Carried, near: Nearby) {
    this.device = device;
    this.pairProblem = "";
    this.screen = "pair";
    await this.offer(near);
    if (this.knows) await this.connect();
  }

  private async remember(id: string, known: boolean) {
    if (this.practicing || this.known.includes(id) === known) return;
    const others = this.known.filter((one) => one !== id);
    this.known = known ? [...others, id] : others;
    await shelf.set("known", this.known);
  }

  /** The code of the next connection. It changes with every one. */
  private async offer(near: Nearby) {
    const key = this.device && this.kit?.keyOf(this.device);
    if (!key || this.connecting) return;
    const code = await codeFor(bytesOf(key), near.nonce);
    this.near = near;
    this.code = code;
  }

  private askCode = () =>
    new Promise<string>((resolve) => {
      this.answerCode = resolve;
      this.asking = true;
    });
  public typeCode(code: string) {
    this.asking = false;
    this.answerCode?.(code.replace(/\D/g, ""));
  }

  public async connect() {
    const { kit, near } = this;
    if (!kit?.radio || !near) return;
    this.connecting = true;
    this.pairProblem = "";
    this.until = Date.now() + PAIR_SECONDS * 1000;
    await this.stopLooking();
    try {
      const link = await Link.open(kit.radio, near, this.askCode);
      this.connecting = false;
      await this.begin(link);
    } catch (error) {
      console.error("Pairing failed:", error);
      this.connecting = false;
      this.code = "";
      this.tried = { nonce: String(near.nonce), until: Date.now() + 3000 };
      this.pairProblem = this.knows
        ? t(
            "It didn't connect. Come closer and try again. If that doesn't help, remove {name} in the Bluetooth settings of this phone.",
            { values: { name: near.name } },
          )
        : t(
            "It didn't pair. The code was wrong, it took too long, or you were too far away.",
          );
      // The device may have forgotten this phone. Then it takes the code again.
      if (this.device) await this.remember(this.device.device.id, false);
      await this.look();
    }
    this.asking = false;
  }

  public async back() {
    this.typeCode("");
    this.screen = "find";
    await this.look();
  }

  // ----------------------------------------------------------- the conversation
  private async begin(link: Link) {
    const device = this.device!;
    this.link = link;
    this.catalog = undefined;
    this.lines = [];
    this.hasAnswered = false;
    link.onpayload = (payload) => {
      this.hear(payload);
      void this.refresh();
    };
    link.onlog = (line) => {
      if (this.paused) return;
      this.lines = [...this.lines.slice(1 - LINES), { at: Date.now(), line }];
    };
    link.onclosed = () => {
      if (this.link !== link) return;
      this.link = undefined;
      this.lastAt = Date.now();
      this.save();
      if (this.screen !== "leave") this.screen = "lost";
    };
    if (this.open?.device !== device.device.id) await this.start(device);
    this.screen = "check";
    this.touched = Date.now();
    try {
      const [info, latest] = await Promise.all([
        link.info(),
        link.latest(),
        this.refresh(),
        link.watch(true),
      ]);
      this.info = info;
      await this.remember(device.device.id, !!info.phones);
      if (latest && !this.latest) this.hear(latest);
      this.hasAnswered = true;
      this.save();
    } catch (error) {
      console.error("The device didn't answer:", error);
    }
  }

  /** Goes on with a visit that wasn't finished, or starts a new one. */
  private async start(device: Carried) {
    const { draft } = this.account;
    this.status = {};
    this.info = undefined;
    this.latest = undefined;
    if (!this.practicing && draft) {
      if (draft.visit.device === device.device.id) {
        this.open = draft.visit;
        this.note = draft.note;
        return;
      }
      await this.account.settle();
    }
    this.open = startVisit(device, crypto.randomUUID(), Date.now());
    this.note = "";
    this.save();
  }

  private hear(payload: FieldPayload) {
    this.latest = payload;
    this.measuredAt = Date.now() - (payload.age_s ?? 0) * 1000;
    this.save();
  }

  private poll() {
    if (this.link && Date.now() - this.touched < NOBODY_HERE) void this.refresh();
  }

  private async refresh() {
    const status = await this.link?.status().catch(() => undefined);
    if (!status) return;
    this.status = status;
    this.save();
  }

  public async show(screen: Screen) {
    this.screen = screen;
    const logs = screen === "log";
    if (logs) this.paused = false;
    await this.link?.watch(true, logs).catch(() => {});
    if (screen === "change") await this.learn();
  }

  // ----------------------------------------------------------------- check
  private names = $derived.by(() => {
    const { device, kit } = this;
    const sensors = device?.sensors ?? [];
    return Object.fromEntries(
      sensors.map(({ key, sensor }) => {
        const own = device?.settings.find((one) => one.key === key)?.nickname;
        const about = kit?.bag.sensors.find(({ id }) => id === sensor)?.name ?? key;
        const several = sensors.filter((one) => one.sensor === sensor).length > 1;
        const number = key.split(":")[1];
        return [key, own || (several && number ? `${about} ${number}` : about)];
      }),
    );
  });

  public checked = $derived(
    this.device && (this.hasAnswered || this.latest)
      ? checkDevice({
          status: this.status,
          latest: this.latest,
          device: this.device,
          highlights: this.kit?.bag.highlights ?? [],
          names: this.names,
          limits: this.kit?.bag.profiles.find(
            ({ id }) => id === this.device?.device.profile,
          )?.problems,
        })
      : undefined,
  );

  // ----------------------------------------------------------------- level
  public adjustables = $derived(
    this.device
      ? adjustablesOf(
          this.device,
          this.kit?.bag.highlights ?? [],
          this.latest?.data,
        )
      : [],
  );

  public async setLevel(one: Adjustable, read: number) {
    const to = offsetFrom(one, read);
    if (to === undefined || !this.open || !this.device) return;
    noteOffset(this.open, one, read, to);
    this.open = { ...this.open };
    this.device = withOffset(this.device, { key: one.key, parameter: one.parameter, to });
    if (!this.practicing) await this.account.keepDevice(this.device);
    this.save();
  }

  // ---------------------------------------------------------------- change
  private async learn() {
    if (this.catalog) return;
    this.catalog = await this.link?.ask("catalog").catch(() => undefined);
  }
  public functions = $derived(
    functionsOf(
      this.catalog,
      this.kit?.bag.commands ?? [],
      this.device?.device.profile as string | undefined,
    ),
  );

  /** What went wrong, or nothing when the device did it. */
  public async call(name: string, value: string, about: ICommandDescription) {
    const { link, open } = this;
    if (!link || !open) return t("The link is closed.");
    let answer: unknown = null;
    let problem = "";
    try {
      answer = await link.call(name, value);
      const refused = isRefused(about, value, answer);
      if (refused) problem = refused.reason || t("The device refused it.");
    } catch (error) {
      const reason = error instanceof FieldError ? error.reason : "";
      const words: Record<string, string> = {
        closed: t("The link closed before the device answered. It may still have done it."),
        silent: t("The device didn't answer. It may still do it."),
        busy: t("The device is busy. Try again in a moment."),
        not_found: t("This device doesn't have this function any more."),
        too_long: t("This is too long for the device."),
      };
      problem = words[reason] ?? t("The device refused it.");
      if (!["closed", "silent"].includes(reason)) return problem;
    }
    noteCall(open, { name, value, answer, about });
    if (this.open?.id === open.id) this.open = { ...open };
    this.save();
    return problem;
  }

  /** What was asked of the device, in words. Also without the device. */
  public sayCall = ({ name, value }: { name: string; value?: string }) => {
    const about = describe(
      this.kit?.bag.commands ?? [],
      "Function",
      name,
      this.device?.device.profile as string | undefined,
    );
    return { what: nameInWords(name), value: inWords(about?.input, value) };
  };

  // ----------------------------------------------------------------- leave
  private draft(): Draft | undefined {
    if (!this.open) return undefined;
    const known = this.checked;
    const before = this.account.draft;
    const isSame = before?.visit.id === this.open.id;
    return {
      visit: this.open,
      note: this.note,
      end: known
        ? {
            at: this.link ? Date.now() : this.lastAt || Date.now(),
            status: this.status,
            version: this.info?.version,
            checked: known,
          }
        : isSame
          ? before?.end
          : undefined,
    };
  }

  public save() {
    if (!this.practicing && this.open) void this.account.keepDraft($state.snapshot(this.draft()) as Draft);
  }

  /** Finishes a visit from before, such as after the phone was restarted. */
  public resume() {
    const { draft, bag } = this.account;
    if (!draft) return;
    this.open = draft.visit;
    this.note = draft.note;
    this.device = bag?.devices.find(({ device }) => device.id === draft.visit.device);
    this.screen = "leave";
  }

  public async finish() {
    const draft = this.draft();
    if (!draft) return;
    const { visit, note, end } = draft;
    const body = finishVisit(visit, { at: Date.now(), ...end, note });
    const { link } = this;
    this.link = undefined;
    if (!this.practicing) await this.account.queue(body, visit.name);
    this.reset();
    this.saved = visit.name;
    await link?.leave();
    await this.look();
  }

  private reset() {
    const { link } = this;
    this.link = undefined;
    void link?.leave();
    this.screen = "find";
    this.device = undefined;
    this.near = undefined;
    this.code = "";
    this.open = undefined;
    this.note = "";
    this.status = {};
    this.info = undefined;
    this.latest = undefined;
    this.hasAnswered = false;
    this.catalog = undefined;
    this.lastAt = 0;
    this.saved = "";
  }

  /** The button of an Android phone. False when there is nowhere to go back to. */
  public goBack() {
    if (this.screen === "find") return false;
    if (this.screen === "pair") void this.back();
    else if (this.screen === "check") this.screen = "leave";
    else if (this.link) void this.show("check");
    else this.screen = this.screen === "leave" ? "lost" : "leave";
    return true;
  }
}
