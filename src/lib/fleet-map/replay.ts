import type { IDevice, ISite, Replay } from "../api/ellipsies/types";

/** Half hours in the replay. The last one is now. */
export const STEPS = 48;
/** Fewer than this can stop at the same moment by chance. */
const SEVERAL = 3;

/** "attention" is online, but something stops the device from doing its job. */
export type State = "online" | "attention" | "offline" | "new";
export const isSending = (state: State) =>
  state === "online" || state === "attention";
type Heard = Pick<IDevice, "id" | "lastTouched">;
/** How many minutes this kind of device may be quiet and still be online. */
type Minutes<D> = (device: D) => number;
/** The ids of the devices that had a problem at a moment. Without one: now. */
type Needs = (at?: number) => Set<string>;

const time = (when?: Date | string | null) => (when ? +new Date(when) : null);

export const stateAt = (
  heard: number | null,
  at: number,
  minutes: number,
  needsLook = false,
): State => {
  if (heard === null) return "new";
  if (at - heard >= minutes * 60_000) return "offline";
  return needsLook ? "attention" : "online";
};

/** When a device was last heard, as it was known at that moment. */
export const heardAt = (
  { id, lastTouched }: Heard,
  replay: Replay<number> | undefined,
  step: number,
): number | null => {
  const last = time(lastTouched);
  if (step >= STEPS || !replay) return last;
  const at = replay.moments[step];
  const ago = replay.devices[String(id)]?.[step];
  if (typeof ago === "number") return at - ago * 1000;
  return last !== null && last <= at ? last : null;
};

export const statesAt = <D extends Heard>(
  devices: D[],
  replay: Replay<number> | undefined,
  step: number,
  minutes: Minutes<D>,
  now: number,
  needs?: Needs,
) => {
  const isNow = step >= STEPS || !replay;
  const at = isNow ? now : replay.moments[step];
  const troubled = needs?.(isNow ? undefined : at);
  return new Map<string, State>(
    devices.map((device) => {
      const id = String(device.id);
      const heard = heardAt(device, replay, step);
      return [id, stateAt(heard, at, minutes(device), troubled?.has(id))];
    }),
  );
};

export type Bar = { online: number; attention: number; offline: number };
export const count = (states: Iterable<State>) => {
  const counts = { online: 0, attention: 0, offline: 0, new: 0 };
  for (const state of states) counts[state]++;
  return counts;
};

/** One bar for each half hour, as it was at the end of it. */
export const tally = <D extends Heard>(
  devices: D[],
  replay: Replay<number>,
  minutes: Minutes<D>,
  now: number,
  needs?: Needs,
): Bar[] =>
  Array.from({ length: STEPS }, (_, i) => {
    const states = statesAt(devices, replay, i + 1, minutes, now, needs);
    const { online, attention, offline } = count(states.values());
    return { online, attention, offline };
  });

type Said = { text: string; values?: Record<string, string | number> };
export type Headline = {
  title: Said;
  /** The devices that are offline, when there are only a few. */
  names: string[];
  /** The ones that send, but need a look. Also only a few. */
  troubled: string[];
  /** Since when, if it is about one device. */
  since: number | null;
  /** They stopped at the same moment, so they share the reason. */
  together: boolean;
  /** Without the ones that need a look. */
  online: number;
  attention: number;
  offline: number;
  new: number;
};

export const headline = <D extends Heard & Pick<IDevice, "name" | "site">>({
  devices,
  sites,
  minutes,
  heard,
  at,
  needs,
}: {
  devices: D[];
  sites: Pick<ISite, "id" | "name">[];
  minutes: Minutes<D>;
  heard: (device: D) => number | null;
  at: number;
  /** The ids of the devices that have a problem at that moment. */
  needs?: Set<string>;
}): Headline => {
  const all = devices.map((device) => {
    const last = heard(device);
    const needsLook = needs?.has(String(device.id));
    return { device, last, state: stateAt(last, at, minutes(device), needsLook) };
  });
  const counts = count(all.map(({ state }) => state));
  const off = all.filter(({ state }) => state === "offline");
  const troubled = all.filter(({ state }) => state === "attention");
  const known = counts.online + counts.attention + counts.offline;
  const few = (some: typeof all) =>
    some.length <= SEVERAL ? some.map(({ device }) => device.name) : [];
  const answer = (title: Said, rest: Partial<Headline> = {}): Headline => ({
    title,
    names: few(off),
    troubled: few(troubled),
    since: null,
    together: false,
    ...counts,
    ...rest,
  });
  /** Each stopped before the others were missed. */
  const stoppedTogether = (some: typeof off) => {
    const last = Math.max(...some.map((one) => one.last!));
    return (
      some.length >= SEVERAL &&
      some.every((one) => last - one.last! < minutes(one.device) * 60_000)
    );
  };

  if (!devices.length) return answer({ text: "No devices yet" });
  if (!known) return answer({ text: "Nothing is reporting yet" });
  if (counts.online === 1 && known === 1) {
    const { name } = all.find(({ state }) => state === "online")!.device;
    return answer({ text: "{name} is online", values: { name } });
  }
  if (counts.online === known) return answer({ text: "All devices are fine" });
  if (!off.length && troubled.length === 1) {
    const [{ name }] = troubled.map(({ device }) => device);
    return answer({ text: "{name} needs a look", values: { name } });
  }
  if (off.length === 1 && !troubled.length) {
    const [{ device, last }] = off;
    return answer(
      { text: "{name} is offline", values: { name: device.name } },
      { since: last },
    );
  }
  if (off.length === known) {
    return answer(
      { text: "No device is online" },
      { together: stoppedTogether(off) },
    );
  }
  for (const { id, name } of sites) {
    const here = off.filter(({ device }) => device.site === id);
    const total = all.filter(
      ({ device, state }) => device.site === id && state !== "new",
    ).length;
    if (here.length < SEVERAL || here.length * 2 < total) continue;
    return answer(
      {
        text: "{offline, number} of {total, number} offline in {site}",
        values: { offline: here.length, total, site: name },
      },
      { together: stoppedTogether(here) },
    );
  }
  return answer({
    text: "{count, plural, one {# device needs} other {# devices need}} a look",
    values: { count: off.length + troubled.length },
  });
};
