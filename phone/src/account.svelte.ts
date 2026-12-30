import { t } from "$lib/i18n";
import type { LatestReading } from "$lib/api/ellipsies/types";
import { readAddress } from "$lib/field/address";
import { carry, withVisits, type Bag, type Carried } from "$lib/field/bag";
import { ofPerson, sendVisits, type Waiting } from "$lib/field/outbox";
import {
  finishVisit,
  type OpenVisit,
  type Visit,
  type VisitBody,
} from "$lib/field/visit";
import { Pass, phoneName } from "./pass";
import { call, forgetSession, type Request } from "./server";
import { safe, shelf } from "./shelf";
import { Vault } from "./vault";

export type Person = { uid: string; name: string; role: number };
/** A visit that is going on, with what is needed to finish it later. */
export type Draft = {
  visit: OpenVisit;
  note: string;
  end?: Omit<Parameters<typeof finishVisit>[1], "note">;
};
type SignedIn = Partial<{
  success: boolean;
  code: boolean;
  pending: boolean;
  limited: boolean;
}>;

const MANAGER = 3;
const EVERY = 5000;
/** Coming back to the app after this long gets the newest of everything. */
const FRESH = 10 * 60_000;
/** To build the app with. People get one that only takes secure addresses. */
export const isForTests = import.meta.env.DEV || import.meta.env.MODE === "test";

const list = (name: string) => `/api/v2/${name}?limit=${EVERY}`;

/** Who works with this phone, for which Command Center, and what they carry. */
export class Account {
  public ready = $state(false);
  public address = $state("");
  public person = $state.raw<Person>();
  public bag = $state.raw<Bag>();
  public keys = $state.raw<Record<string, string>>({});
  public syncedAt = $state(0);
  public waiting = $state.raw<Waiting[]>([]);
  public draft = $state.raw<Draft>();
  public online = $state(true);
  /** The session is over. What is on the phone still works. */
  public signedOut = $state(false);
  /** Why this person can't work on devices. */
  public notAllowed = $state(false);
  public busy = $state(false);
  /** Why the last try to get or send something didn't work. */
  public problem = $state("");
  /** It signs in again by itself, for a month after the last contact. */
  public stays = $state(false);
  /** Anybody can open this phone, so it doesn't stay signed in. */
  public noCode = $state(false);
  /** Nothing when the phone doesn't say. */
  private readonly isSecure: () => Promise<boolean | undefined>;
  private readonly vault = new Vault(safe);
  private readonly pass = new Pass(safe, (path, request) =>
    call(this.address, path, request),
  );
  private running?: Promise<void>;

  public mine = $derived(
    this.person
      ? ofPerson(this.waiting, {
          person: this.person.uid,
          address: this.address,
        }).mine
      : [],
  );

  public constructor(isSecure: Account["isSecure"]) {
    this.isSecure = isSecure;
  }

  // ------------------------------------------------------------- this phone
  public async load() {
    // An iPhone keeps the keychain of an app that was removed.
    if (!(await shelf.get("installed"))) {
      await safe.clear();
      await shelf.set("installed", true);
    }
    this.address = (await shelf.get("address")) ?? "";
    this.person = await shelf.get("person");
    this.waiting = (await shelf.get("waiting")) ?? [];
    this.draft = await shelf.get("draft");
    await this.checkPhone();
    const kept = await this.vault.read(Date.now());
    if (kept) {
      this.keys = kept.keys;
      this.syncedAt = kept.syncedAt;
      this.bag = await shelf.get("bag");
    } else {
      await shelf.set("bag", undefined);
    }
    this.ready = true;
  }

  private async keepWaiting(waiting: Waiting[]) {
    this.waiting = waiting;
    await shelf.set("waiting", waiting);
  }

  /** Written after every change, because a phone can stop at any moment. */
  public async keepDraft(draft?: Draft) {
    this.draft = draft;
    await shelf.set("draft", draft);
  }

  public async keepDevice(device: Carried) {
    if (!this.bag) return;
    const devices = this.bag.devices.map((one) =>
      one.device.id === device.device.id ? device : one,
    );
    this.bag = { ...this.bag, devices };
    await shelf.set("bag", this.bag);
  }

  /** The keys and the devices. Visits that weren't sent stay. */
  private async empty() {
    this.keys = {};
    this.bag = undefined;
    this.syncedAt = 0;
    await this.vault.wipe();
    await shelf.set("bag", undefined);
  }

  // ---------------------------------------------------------------- sign in
  /** Asks as this person. When the session ran out, it gets a new one first. */
  private ask = async <T>(path: string, request?: Request) => {
    const answer = await call<T>(this.address, path, request);
    if (answer.status !== 401) return answer;
    const status = await this.pass.renew();
    return status === 200
      ? call<T>(this.address, path, request)
      : { ...answer, status };
  };

  /**
   * Only on a phone with a code of its own. Whoever finds one without it could
   * use it for a month.
   */
  private async stay() {
    if (await this.isSecure()) {
      await this.pass.get(phoneName(navigator.userAgent)).catch(() => false);
    }
    this.stays = !!(await this.pass.read());
  }

  /** Somebody can take the code off their phone later. */
  public async checkPhone() {
    this.noCode = (await this.isSecure()) === false;
    if (this.noCode) await this.pass.forget();
    this.stays = !!(await this.pass.read());
  }

  /** What went wrong, or nothing. */
  public async choose(typed: string) {
    const address = readAddress(typed, isForTests);
    if (!address) {
      return t("Type the address as you see it in your browser. It starts with https.");
    }
    const { status, data } = await call<{ ok?: boolean }>(
      address,
      "/api/v1/users/session",
    );
    if (!status) return t("Nothing answers there. Check the address and your signal.");
    if (typeof data?.ok !== "boolean") return t("There is no Command Center at this address.");
    this.address = address;
    await shelf.set("address", address);
    return "";
  }

  public async leaveAddress() {
    this.address = "";
    await shelf.set("address", undefined);
  }

  /** "code" when they still have to type the one from the email. */
  public async signIn(identifier: string, password: string) {
    const { status, data } = await call<SignedIn>(
      this.address,
      "/api/v1/users/login",
      { method: "POST", body: { identifier: identifier.trim(), password } },
    );
    if (data?.success) return this.welcome();
    if (data?.code) return "code";
    if (data?.limited) return t("Too many tries. Wait an hour.");
    if (data?.pending) return t("Someone still has to let you in. Ask a user manager.");
    if (status === 401) return t("Wrong username or password");
    return this.why(status);
  }

  public async typeCode(code: string) {
    const { status, message } = await call(
      this.address,
      "/api/v1/users/account/otp/verify",
      { method: "POST", body: { code: code.trim() } },
    );
    if (status === 200) return this.welcome();
    if (status === 403) return t("That code isn't right, or it is too old.");
    if (status === 429) return t("Too many tries. Wait an hour.");
    return message ? t(message) : this.why(status);
  }

  private why = (status: number) =>
    status
      ? t("Command Center has a problem. Try again in a moment.")
      : t("No answer. Check your signal and try again.");

  private async welcome() {
    const { status, data } = await call<Person>(this.address, "/api/v1/users/me");
    if (status !== 200 || !data) return this.why(status);
    if (this.person?.uid !== data.uid) {
      await this.settle();
      await this.empty();
    }
    this.person = data;
    await shelf.set("person", data);
    this.signedOut = false;
    await this.stay();
    await this.sync();
    return "";
  }

  /** A visit that is still open belongs to whoever made it. */
  public async settle() {
    const { draft, person, address } = this;
    if (!draft || !person) return;
    const { visit, note, end } = draft;
    const body = finishVisit(visit, { at: visit.startedAt, ...end, note });
    const one = { body, name: visit.name, person: person.uid, address };
    await this.keepWaiting([...this.waiting, one]);
    await this.keepDraft();
  }

  public async signOut() {
    await this.settle();
    if (this.online) {
      const phone = await this.pass.read();
      const body = { phone: phone ?? undefined };
      await call(this.address, "/api/v1/users/logout", { method: "POST", body });
    }
    await forgetSession();
    await this.pass.forget();
    this.stays = false;
    await this.empty();
    this.person = undefined;
    this.signedOut = false;
    this.notAllowed = false;
    this.problem = "";
    await shelf.set("person", undefined);
  }

  // --------------------------------------------------------- send and refresh
  public async queue(body: VisitBody, name: string) {
    const { person, address } = this;
    if (!person) return;
    const one = { body, name, person: person.uid, address };
    await this.keepWaiting([...this.waiting, one]);
    await this.keepDraft();
    void this.sync();
  }

  public forget = (id: string) =>
    this.keepWaiting(this.waiting.filter(({ body }) => body.id !== id));

  /** Sends what waits, then gets the newest of everything. One at a time. */
  public sync = (again = false) =>
    (this.running ??= this.run(again).finally(() => {
      this.running = undefined;
      this.busy = false;
    }));

  public freshen = () => {
    if (this.mine.length || Date.now() - this.syncedAt > FRESH) void this.sync();
  };

  private async run(again: boolean) {
    if (!this.person || !this.online) return;
    this.busy = true;
    this.problem = "";
    const send = (body: VisitBody) =>
      this.ask<Visit>("/api/v2/visits/record", { method: "POST", body });
    const { waiting, sent, stopped } = await sendVisits(this.mine, send, { again });
    // Another one can have come in meanwhile.
    const done = new Set(sent.map(({ id }) => id));
    const told = new Map(waiting.map((one) => [one.body.id, one]));
    await this.keepWaiting(
      this.waiting
        .filter(({ body }) => !done.has(body.id))
        .map((one) => told.get(one.body.id) ?? one),
    );
    if (stopped === "signIn") return this.ended();
    if (stopped) return void (this.problem = this.why(stopped === "offline" ? 0 : 500));
    await this.refresh();
  }

  private ended() {
    this.signedOut = true;
    this.stays = false;
  }

  private async refresh() {
    const get = <T>(path: string) => this.ask<T>(path);
    const [me, keys, latest, sites, highlights, sensors, profiles, commands, visits] =
      await Promise.all([
        get<Person>("/api/v1/users/me"),
        get<{ device: string; key: string }[]>("/api/v2/visits/keys"),
        get<LatestReading[]>("/api/v2/devices/latest"),
        get<Bag["sites"]>(list("sites")),
        get<Bag["highlights"]>(list("highlights")),
        get<Bag["sensors"]>(list("sensors")),
        get<Bag["profiles"]>(list("deviceprofiles")),
        get<Bag["commands"]>(list("commanddescriptions")),
        get<Visit[]>("/api/v2/visits/recent"),
      ]);
    if (me.status === 401 || keys.status === 401) return this.ended();
    if (me.status === 200 && me.data) {
      this.person = me.data;
      await shelf.set("person", me.data);
    }
    this.notAllowed = keys.status === 403 || (this.person?.role ?? 0) < MANAGER;
    if (this.notAllowed) return this.empty();
    const all = [keys, latest, sites, highlights, sensors, profiles, commands, visits];
    const failed = all.find(({ status, data }) => status !== 200 || !Array.isArray(data));
    // The old ones are better than half of the new ones.
    if (failed) return void (this.problem = this.why(failed.status));

    const devices = latest.data!.map((one) => carry(one, highlights.data!));
    const open = [
      ...this.mine.map(({ body }) => body),
      ...(this.draft ? [this.draft.visit] : []),
    ];
    this.bag = {
      devices: withVisits(devices, open),
      sites: sites.data!.map(({ id, name, timezone }) => ({ id, name, timezone })),
      highlights: highlights.data!,
      sensors: sensors.data!.map(({ id, name }) => ({ id, name })),
      profiles: profiles.data!.map(({ id, name, problems }) => ({ id, name, problems })),
      commands: commands.data!,
      visits: visits.data!,
    };
    await shelf.set("bag", this.bag);
    const kept = await this.vault.write(keys.data!, Date.now());
    this.keys = kept.keys;
    this.syncedAt = kept.syncedAt;
    this.signedOut = false;
  }
}
