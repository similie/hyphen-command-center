import type {
  IDeviceProblem,
  ProblemKind,
  ProblemLimits,
} from "./api/ellipsies/types";
import { withUnit } from "./highlights.ts";
import { ago } from "./time-zones.ts";

/** What stops a device from doing its job, in words. The API finds the problems. */
type Said = { text: string; values?: Record<string, string | number> };

export const KINDS = [
  "offline",
  "battery",
  "no_reading",
  "signal",
  "rolled_back",
] as const satisfies ProblemKind[];

export const TITLES: Record<ProblemKind, string> = {
  offline: "Offline",
  battery: "Battery low",
  no_reading: "No reading from a sensor",
  signal: "Weak signal",
  rolled_back: "Update rolled back",
};
/** After the name of a device. */
export const SHORT: Record<ProblemKind, string> = {
  offline: "offline",
  battery: "battery low",
  no_reading: "no reading from a sensor",
  signal: "weak signal",
  rolled_back: "update rolled back",
};
/** The normal limits. A device profile can have others. */
export const RULES: Record<ProblemKind, string> = {
  offline: "Silent for longer than its profile allows.",
  battery: "Below 30% twice in a row, until it is back at 35%.",
  no_reading: "Three empty readings in a row.",
  signal: "Below 10 of 31 for an hour.",
  rolled_back: "New firmware did not work, so the device went back.",
};

const amount = (value: number, unit: string, locale?: string) =>
  withUnit(
    new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value),
    unit,
  );

/** What was seen. The title already says what kind of problem it is. */
export const said = (
  { kind, detail, startedAt }: Pick<IDeviceProblem, "kind" | "detail" | "startedAt">,
  now: number,
  locale?: string,
): Said => {
  const { value, unit, solar, battery, batteryUnit, name, readings, build, running } =
    detail;
  if (kind === "offline") {
    const last = ago(startedAt, now, locale);
    return battery === undefined
      ? { text: "Last heard {ago}", values: { ago: last } }
      : {
          text: "Last heard {ago}, battery {battery}",
          values: { ago: last, battery: amount(battery, batteryUnit ?? "%", locale) },
        };
  }
  if (kind === "no_reading") {
    const list = readings?.join(", ");
    if (name && list)
      return { text: "{name}: {readings}", values: { name, readings: list } };
    return { text: "{name}", values: { name: name || list || "" } };
  }
  if (kind === "rolled_back") {
    if (build && running)
      return {
        text: "Build {build} failed, it runs {running}",
        values: { build, running },
      };
    return build
      ? { text: "Build {build} failed", values: { build } }
      : { text: "It went back to its previous firmware" };
  }
  if (value === undefined) return { text: TITLES[kind] };
  if (kind === "signal" && unit === undefined)
    return { text: "{value} of 31", values: { value: amount(value, "", locale) } };
  const last = amount(value, unit ?? "%", locale);
  return solar === undefined
    ? { text: "{value}", values: { value: last } }
    : {
        text: "{value}, solar {solar}",
        values: { value: last, solar: amount(solar, "V", locale) },
      };
};

/** What to try, the easiest first. Some steps need a function of the device. */
const TIPS: Record<ProblemKind, (string | { needs: string; text: string })[]> = {
  offline: [
    "Check whether other devices at the site are offline too. If they are, it is probably the network or the power there.",
    "Look at its last battery level. If that was low, it is probably power.",
    "If someone is near it, restart it.",
  ],
  battery: [
    "If it has a solar panel, clean it and check for new shade.",
    {
      needs: "setLowPowerMode",
      text: "Set low power mode to -1, so the radio follows the battery.",
    },
    "If it keeps falling while it charges, replace the battery.",
  ],
  no_reading: [
    "Look for something under or on the sensor.",
    "Check the cable and the connector.",
    "Restart the device. If the reading stays empty, replace the sensor.",
  ],
  signal: [
    "Raise or turn the antenna.",
    "Check whether the operator changed something nearby.",
  ],
  rolled_back: [
    "The device works on its previous firmware, so there is no hurry.",
    "Check the network settings in the firmware, then flash it again.",
  ],
};
export const tipsFor = (kind: ProblemKind, functions: string[] = []) =>
  TIPS[kind].flatMap((tip) =>
    typeof tip === "string" ? [tip] : functions.includes(tip.needs) ? [tip.text] : [],
  );

// ---------- which ones
const isOpen = ({ endedAt }: IDeviceProblem) => !endedAt;
export const countOf = (list: IDeviceProblem[]) => list.filter(isOpen).length;
/** Silent devices first, because they send nothing at all. Then the newest. */
export const openFirst = (list: IDeviceProblem[]) =>
  list
    .filter(isOpen)
    .sort(
      (a, b) =>
        Number(b.kind === "offline") - Number(a.kind === "offline") ||
        +new Date(b.startedAt) - +new Date(a.startedAt),
    );
const DAY = 24 * 60 * 60_000;
export const endedLately = (list: IDeviceProblem[], now: number) =>
  list
    .filter(({ endedAt }) => endedAt && now - +new Date(endedAt) < DAY)
    .sort((a, b) => +new Date(b.endedAt!) - +new Date(a.endedAt!));

/** The problems of devices that still send, at one moment. Without one: now. */
export const troublesAt = (list: IDeviceProblem[], at = Infinity) =>
  list.filter(
    ({ kind, startedAt, endedAt }) =>
      kind !== "offline" &&
      +new Date(startedAt) <= at &&
      (!endedAt || +new Date(endedAt) > at),
  );
export const needsLook = (list: IDeviceProblem[], at?: number) =>
  new Set(troublesAt(list, at).map(({ device }) => String(device)));

/** "2 hours" */
export const lasted = (
  { startedAt, endedAt }: Pick<IDeviceProblem, "startedAt" | "endedAt">,
  locale?: string,
) => {
  const minutes = (+new Date(endedAt!) - +new Date(startedAt)) / 60_000;
  const [count, unit] =
    minutes >= 48 * 60
      ? [minutes / (24 * 60), "day"]
      : minutes >= 60
        ? [minutes / 60, "hour"]
        : [Math.max(1, minutes), "minute"];
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: unit as string,
    unitDisplay: "long",
    maximumFractionDigits: 0,
    roundingMode: "floor",
  } as Intl.NumberFormatOptions).format(count as number);
};

// ---------- emails
export type ProblemEmails = Record<ProblemKind, boolean>;
/** A weak signal is often nobody's fault, so that one is only on the page. */
const USUAL_EMAILS: ProblemEmails = {
  offline: true,
  battery: true,
  no_reading: true,
  signal: false,
  rolled_back: true,
};
export const emailsIn = (saved?: Record<string, boolean> | null): ProblemEmails => ({
  ...USUAL_EMAILS,
  ...saved,
});

// ---------- the limits of a profile
export type LimitsForm = ReturnType<typeof limitsIn>;
/** Every limit, for a form. The API uses the same normal ones. */
export const limitsIn = (saved: ProblemLimits = {}) => {
  const { offline, battery, no_reading, signal, rolled_back } = saved;
  return {
    offline: { on: offline?.on !== false },
    battery: {
      on: battery?.on !== false,
      below: battery?.below ?? 30,
      until: battery?.until ?? battery?.below ?? 35,
      key: battery?.key ?? "",
      unit: battery?.unit ?? "",
    },
    no_reading: { on: no_reading?.on !== false, times: no_reading?.times ?? 3 },
    signal: {
      on: signal?.on !== false,
      below: signal?.below ?? 10,
      minutes: signal?.minutes ?? 60,
      key: signal?.key ?? "",
      unit: signal?.unit ?? "",
    },
    rolled_back: { on: rolled_back?.on !== false },
  };
};
/** Only what isn't normal, so that a better normal limit reaches every profile. */
export const limitsFrom = (form: LimitsForm): ProblemLimits => {
  const normal = limitsIn();
  const { battery, no_reading, signal } = form;
  const place = ({ key, unit }: { key: string; unit: string }) =>
    key.trim() && {
      key: key.trim(),
      ...(unit.trim() && { unit: unit.trim() }),
    };
  // The form shows what is wrong, except when this problem is switched off.
  const ownBattery =
    battery.until >= battery.below &&
    (battery.below !== normal.battery.below || battery.until !== normal.battery.until);
  const changed: Required<ProblemLimits> = {
    offline: {},
    battery: {
      ...(ownBattery && { below: battery.below, until: battery.until }),
      ...place(battery),
    },
    no_reading: {
      ...(no_reading.times !== normal.no_reading.times && { times: no_reading.times }),
    },
    signal: {
      ...(signal.below !== normal.signal.below && { below: signal.below }),
      ...(signal.minutes !== normal.signal.minutes && { minutes: signal.minutes }),
      ...place(signal),
    },
    rolled_back: {},
  };
  return Object.fromEntries(
    KINDS.map((kind) => [
      kind,
      { ...(!form[kind].on && { on: false }), ...changed[kind] },
    ]).filter(([, limits]) => Object.keys(limits).length),
  );
};
