import type {
  HighlightDisplay,
  HighlightSource,
  IHighlight,
  LatestReading,
} from "$lib/api/ellipsies/types";
import type { Units } from "./preferences.ts";
import { inUnits } from "./units.ts";

/**
 * What the messages of a device mean. Everything here follows from the
 * highlights people set up: a value that none of them points at is left out.
 * Values are converted for showing only.
 */
export type Reading = {
  /** The same for the same value of the same device, every time. */
  id: string;
  highlight: string;
  /** What it is, without which sensor it comes from. */
  name: string;
  label: string;
  unit: string;
  decimals: number;
  show: HighlightDisplay;
  /** Where in the message it was found. */
  parameter: string;
  /** The sensor it comes from. Empty when it comes from the profile. */
  sensorKey?: string;
  raw?: unknown;
  value: number | null;
  /**
   * "none": the sensor gave no reading. "missing": it isn't in this message.
   * "shared": two sensors send it under one name, so nobody can tell whose it is.
   */
  state: "ok" | "none" | "missing" | "shared";
};

/** The setting key for values that come from the profile, as in the API. */
export const FROM_PROFILE = "*";
/** What HyphenOS sends when a sensor is silent. Only a suggestion in the form. */
export const USUAL_NO_READING = "-9999";

type Values = Map<string, unknown>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

const collect = (value: unknown, path: string, into: Values) => {
  if (isObject(value) || Array.isArray(value)) {
    for (const [key, item] of Object.entries(value))
      collect(item, path ? `${path}.${key}` : key, into);
  } else if (path && !into.has(path)) into.set(path, value);
};

/**
 * The values in a message by name. Readings can be in "payload", "payload-1"
 * and so on; those go by their own name. Anything else goes by its path, so
 * `{ "air": { "temp": 21 } }` has "air.temp".
 */
export const valuesIn = (content: unknown): Values => {
  const values: Values = new Map();
  if (!isObject(content)) return values;
  const groups = Object.keys(content).filter(
    (key) => /^payload(-\d+)?$/.test(key) && isObject(content[key]),
  );
  for (const key of groups) collect(content[key], "", values);
  // The rest is about the message when the readings have a place of their own.
  if (!groups.length) collect(content, "", values);
  return values;
};

const asNumber = (value: unknown) => {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || !value.trim()) return NaN;
  return Number(value);
};

/** The parameters someone can choose from: the ones that hold a number. */
export const parametersIn = (content: unknown) =>
  [...valuesIn(content)]
    .filter(([, value]) => value === null || Number.isFinite(asNumber(value)))
    .map(([key]) => key);

/** Undefined when the sensor gave no reading. */
export const readNumber = (
  raw: unknown,
  { noReading = [] }: Pick<HighlightSource, "noReading">,
) => {
  const value = asNumber(raw);
  const silent = noReading.some((none) =>
    typeof none === "number" ? none === value : none === raw,
  );
  return silent || !Number.isFinite(value) ? undefined : value;
};

/**
 * One device can have several of the same sensor. HyphenOS then puts the
 * number of the sensor behind the name: "vwc_1" for "soil_moisture:1", and
 * "dist_0" for a sensor that only has a pin. A name that is in the message as
 * it was typed always works, so other firmware doesn't need to do this.
 */
const namesFor = (key: string, sensorKey: string, siblings: string[]) => {
  const number = sensorKey.split(":")[1];
  const others = siblings.filter((other) => other !== sensorKey);
  const zeroIsTaken = others.some((other) => other.split(":")[1] === "0");
  return [
    ...(number ? [`${key}_${number}`] : []),
    ...(zeroIsTaken ? [] : [`${key}_0`]),
    key,
  ];
};

/** The name without the number of the sensor, for a device that has it. */
export const plainName = (parameter: string, sensorKeys: string[]) => {
  const numbers = sensorKeys.map((key) => key.split(":")[1]).filter(Boolean);
  const end = [...numbers, "0"].find((n) => parameter.endsWith(`_${n}`));
  return end ? parameter.slice(0, -end.length - 1) : parameter;
};

type Place = {
  highlight: IHighlight;
  source: HighlightSource;
  sensorKey?: string;
  parameter: string;
  several: boolean;
};

const placesOf = (
  { device, sensors }: Pick<LatestReading, "device" | "sensors">,
  highlights: IHighlight[],
  values: Values,
) => {
  const places: Place[] = [];
  for (const highlight of highlights) {
    const mine: Place[] = [];
    for (const source of highlight.sources) {
      const keys = sensors
        .filter(({ sensor }) => sensor === source.sensor)
        .map(({ key }) => key);
      for (const sensorKey of keys) {
        const names = namesFor(source.key, sensorKey, keys);
        const parameter = names.find((name) => values.has(name)) ?? source.key;
        mine.push({
          highlight,
          source,
          sensorKey,
          parameter,
          several: keys.length > 1,
        });
      }
    }
    for (const source of highlight.sources) {
      if (!source.profile || source.profile !== device.profile) continue;
      // The sensor knows more about the same value than the profile does.
      if (mine.some(({ parameter }) => parameter === source.key)) continue;
      mine.push({ highlight, source, parameter: source.key, several: false });
    }
    places.push(...mine);
  }
  return places;
};

/** Everything that is highlighted for this device, the main reading first. */
export const readingsOf = (
  latest: Pick<LatestReading, "device" | "sensors" | "settings">,
  highlights: IHighlight[],
  content: unknown,
): Reading[] => {
  const values = valuesIn(content);
  const inOrder = [...highlights].sort((a, b) => a.position - b.position);
  const places = placesOf(latest, inOrder, values);
  return places.flatMap((place) => {
    const { highlight, source, sensorKey, parameter } = place;
    const setting = latest.settings.find(
      ({ key }) => key === (sensorKey ?? FROM_PROFILE),
    );
    const own = setting?.overrides[source.key] ?? {};
    const show = own.show ?? highlight.show;
    if (show === "hidden") return [];

    const name = own.label ?? source.label ?? highlight.name;
    const which =
      setting?.nickname ??
      (place.several ? sensorKey!.split(":").slice(1).join(":") : "");
    const raw = values.get(parameter);
    const number = readNumber(raw, source);
    const shared = places.some(
      (other) =>
        other !== place &&
        other.highlight === highlight &&
        other.source === source &&
        other.parameter === parameter,
    );
    const state = !values.has(parameter)
      ? "missing"
      : shared
        ? "shared"
        : number === undefined
          ? "none"
          : "ok";
    return [
      {
        id: [highlight.id, sensorKey ?? FROM_PROFILE, source.key].join(" "),
        highlight: String(highlight.id),
        name,
        label: which ? `${name}, ${which}` : name,
        unit: highlight.unit,
        decimals: highlight.decimals,
        show,
        parameter,
        sensorKey,
        raw,
        value:
          state === "ok"
            ? number! * (own.scale ?? source.scale ?? 1) +
              (own.offset ?? source.offset ?? 0)
            : null,
        state,
      },
    ];
  });
};

/** A value that needs to know something about this one device, such as a height. */
export type Adjustable = Pick<Reading, "id" | "label" | "unit" | "decimals"> & {
  /** What to call it: "Height of the sensor above the zero of the gauge". */
  ask: string;
  /** Where it is kept: the sensor, and the parameter of its source. */
  key: string;
  parameter: string;
  /** What the sensor sent. Nothing when it gave no reading. */
  raw: number | null;
  scale: number;
  /** Set for this device. Nothing when it follows the highlight. */
  own: number | null;
  offset: number;
};

/** The values of a device that somebody can set on the spot. */
export const adjustablesOf = (
  latest: Pick<LatestReading, "device" | "sensors" | "settings">,
  highlights: IHighlight[],
  content: unknown,
): Adjustable[] => {
  const values = valuesIn(content);
  const readings = readingsOf(latest, highlights, content);
  return placesOf(latest, highlights, values).flatMap(
    ({ highlight, source, sensorKey, parameter }) => {
      const key = sensorKey ?? FROM_PROFILE;
      const id = [highlight.id, key, source.key].join(" ");
      const reading = readings.find((one) => one.id === id);
      if (!source.ask || !reading) return [];
      const own = latest.settings.find((one) => one.key === key)?.overrides[
        source.key
      ];
      const { label, unit, decimals, state } = reading;
      const raw = readNumber(values.get(parameter), source);
      return [
        {
          id,
          label,
          unit,
          decimals,
          ask: source.ask,
          key,
          parameter: source.key,
          raw: state === "ok" ? raw! : null,
          scale: own?.scale ?? source.scale ?? 1,
          own: own?.offset ?? null,
          offset: own?.offset ?? source.offset ?? 0,
        },
      ];
    },
  );
};

/** What a device is about, in one value: the one somebody picked for it, or the first. */
export const mainReading = (readings: Reading[], picked?: unknown) =>
  readings.find(({ id }) => id === picked) ??
  readings.find(({ state }) => state !== "missing") ??
  readings[0];

/**
 * What a device sent last before a moment. Some send every value in a message
 * of its own, so what isn't in the last one can be in an earlier one.
 */
export const readingsBefore = (
  latest: Pick<LatestReading, "device" | "sensors" | "settings">,
  highlights: IHighlight[],
  /** The oldest first. */
  messages: { at: number; content: unknown }[],
  at: number,
  most = 40,
): Reading[] => {
  let found: Reading[] = [];
  let last = messages.length - 1;
  while (last >= 0 && messages[last].at > at) last--;
  for (let i = last; i >= 0 && i > last - most; i--) {
    const readings = readingsOf(latest, highlights, messages[i].content);
    found = found.length
      ? found.map((one) =>
          one.state === "missing"
            ? (readings.find(({ id }) => id === one.id) ?? one)
            : one,
        )
      : readings;
    if (found.every(({ state }) => state !== "missing")) break;
  }
  return found;
};

/** For a device on the map that shows nothing but its name. */
export const ONLY_NAME = "none";
/** What the map shows next to a device: the main reading, or another choice. */
export const onMap = (
  readings: Reading[],
  meta: Record<string, unknown> = {},
) =>
  meta.mapReading === ONLY_NAME
    ? undefined
    : (readings.find(({ id }) => id === meta.mapReading) ??
      mainReading(readings, meta.mainReading));

/** The reading somebody picked, then the others in the order they had. */
export const pickedFirst = <R extends { id: string }>(
  readings: R[],
  picked?: unknown,
): R[] => [
  ...readings.filter(({ id }) => id === picked),
  ...readings.filter(({ id }) => id !== picked),
];

/** Parameters in the message that no highlight uses. */
export const withoutMeaning = (content: unknown, readings: Reading[]) =>
  parametersIn(content).filter(
    (name) => !readings.some(({ parameter }) => parameter === name),
  );

export type Choice = {
  key: string;
  /** What a device sent under this name last. */
  sample: unknown;
  device: string;
};

/**
 * What can be picked as a parameter: everything these devices sent last. For
 * a sensor, the number that tells two of them apart is left off.
 */
export const choicesFrom = (
  found: LatestReading[],
  sensor?: string,
): Choice[] => {
  const choices = new Map<string, Choice>();
  for (const { device, sensors, message } of found) {
    const values = valuesIn(message?.content);
    const keys = sensors.filter((s) => s.sensor === sensor).map((s) => s.key);
    for (const name of parametersIn(message?.content)) {
      const key = sensor ? plainName(name, keys) : name;
      if (choices.has(key)) continue;
      choices.set(key, { key, sample: values.get(name), device: device.name });
    }
  }
  return [...choices.values()].sort((a, b) => a.key.localeCompare(b.key));
};

/** "-9999, n/a" as it is typed, and as it is kept. */
export const typedNoReading = (values: (number | string)[] = []) =>
  values.join(", ");
export const readNoReading = (typed: string) =>
  typed
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean)
    .map((word) => (Number.isFinite(Number(word)) ? Number(word) : word));

export const formatNumber = (
  value: number,
  { decimals }: Pick<Reading, "decimals">,
  locale?: string,
) =>
  new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);

/** "21.4 °C", "64%" */
export const withUnit = (text: string, unit: string) =>
  unit === "%" ? `${text}%` : unit ? `${text} ${unit}` : text;

type Measured = Pick<Reading, "unit" | "decimals">;
/** How values of one reading are written for somebody. */
export const wordsFor = (
  reading: Measured,
  units?: Units | null,
  locale?: string,
) => {
  const as = inUnits(reading, units);
  const number = (value: number) => formatNumber(as.of(value), as, locale);
  return {
    number,
    words: (value: number) => withUnit(number(value), as.unit),
    /** For a graph, which needs the number itself. */
    of: as.of,
  };
};
