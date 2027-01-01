import type { OverTime } from "$lib/api/ellipsies/types";

/** Looking back at one reading of a device, as the API answers it. */
export const RANGES = ["day", "week", "month", "year"] as const;
export type Range = (typeof RANGES)[number];

export type History = {
  device: string;
  reading: string;
  range: Range;
  /** The first day, such as "2026-12-01". Null for the latest: the last 24 hours, 7 or 30 days, or 12 months. */
  on: string | null;
  /** What to ask for to go back. Null when there is nothing before. */
  before: string | null;
  /** The same to go on. "now" is the latest, and null when this is it. */
  after: string | null;
  /** Its days and hours are those of the place. */
  zone: string;
  from: number;
  to: number;
  overTime: OverTime;
  /** How long one point stands for. A "reading" is a moment. */
  step: "reading" | "hour" | "day" | "month";
  at: number[];
  value: (number | null)[];
  low?: (number | null)[];
  high?: (number | null)[];
  whole: { value: number; low: number | null; high: number | null } | null;
  /** Older messages are still being counted, so there can be more soon. */
  filling: boolean;
};

/** What of it makes a graph. */
export type Points = Omit<History, "device" | "reading">;

const DAY = 24 * 60 * 60_000;

/** A reading that came in after the page asked. The last 24 hours move along. */
export const withNew = (
  history: Points,
  at: number,
  value: number | null,
): Points => {
  const { range, on, step } = history;
  if (range !== "day" || on || step !== "reading") return history;
  if (at <= (history.at.at(-1) ?? 0)) return history;
  const from = at - DAY;
  const gone = history.at.filter((one) => one < from).length;
  return {
    ...history,
    from,
    to: at,
    at: [...history.at.slice(gone), at],
    value: [...history.value.slice(gone), value],
  };
};

/** When each step ends. The next one starts there. */
const endOf = ({ at, to }: Points, i: number) => at[i + 1] ?? to;

export type Drawing = {
  /** A step is drawn in its middle. */
  x: number[];
  value: (number | null)[];
  low?: (number | null)[];
  high?: (number | null)[];
  /** Which point of the history it is. -1 is a gap in the line. */
  point: number[];
  /** How far from a point somebody can be and still mean it. */
  reach: number;
};

/** The points of a graph, in the unit somebody wants to see. */
export const drawingOf = (
  history: Points,
  of: (value: number) => number = (value) => value,
): Drawing => {
  const { at, step } = history;
  const shown = (values: (number | null)[]) =>
    values.map((value) => (value === null ? null : of(value)));
  const point = at.map((_, i) => i);
  if (step !== "reading") {
    return {
      x: at.map((start, i) => (start + endOf(history, i)) / 2),
      reach: at.length ? Math.max(...at.map((start, i) => endOf(history, i) - start)) / 2 : 0,
      value: shown(history.value),
      ...(history.low && { low: shown(history.low) }),
      ...(history.high && { high: shown(history.high) }),
      point,
    };
  }
  // A pause much longer than usual means that the device was silent.
  const pauses = at.slice(1).map((one, i) => one - at[i]);
  const usual =
    [...pauses].sort((a, b) => a - b)[Math.floor(pauses.length / 2)] ?? 0;
  const reach = usual ? usual * 1.5 : DAY / 48;
  const drawing: Drawing = { x: [], value: [], point: [], reach };
  const values = shown(history.value);
  for (const i of point) {
    if (i && pauses[i - 1] > usual * 3) {
      drawing.x.push(at[i - 1] + 1);
      drawing.value.push(null);
      drawing.point.push(-1);
    }
    // Two can be from the same moment, and a graph needs them one after the other.
    drawing.x.push(Math.max(at[i], (drawing.x.at(-1) ?? 0) + 1));
    drawing.value.push(values[i]);
    drawing.point.push(i);
  }
  return drawing;
};

/** The ones with nothing beside them. A line can't show them. */
export const loneOnes = (values: (number | null)[]) =>
  values.flatMap((value, i) =>
    value !== null &&
    (values[i - 1] ?? null) === null &&
    (values[i + 1] ?? null) === null
      ? [i]
      : [],
  );

// ---------- several in one graph
/** More can't be told apart, and then a graph says nothing. */
export const MOST_LINES = 8;
/** After these, a colour comes back: dashed, or as the outline of a bar. */
export const LINE_COLOURS = 4;

/** Where in a drawing a moment is, or nothing when nothing was measured around it. */
export const nearest = (
  { x, value, reach }: Drawing,
  at: number,
  within = reach,
): number | undefined => {
  let found: number | undefined;
  x.forEach((one, i) => {
    if (value[i] === null || Math.abs(one - at) > within) return;
    if (found === undefined || Math.abs(one - at) < Math.abs(x[found] - at)) found = i;
  });
  return found;
};

type Column = (number | null | undefined)[];
/** One scale of time for all of them. What others measured at another moment is no gap, so it is undefined. */
export const aligned = (
  lines: { x: number[]; columns: Column[] }[],
): [number[], ...Column[]] => {
  const x = [...new Set(lines.flatMap((line) => line.x))].sort((a, b) => a - b);
  const columns = lines.flatMap((line) => {
    const place = new Map(line.x.map((at, i) => [at, i]));
    return line.columns.map((column) =>
      x.map((at) => (place.has(at) ? column[place.get(at)!] : undefined)),
    );
  });
  return [x, ...columns];
};

/** Bars of the same step stand beside each other: how far each is from the middle, and how wide, as a part of the step. */
export const besides = (count: number, i: number) =>
  count === 1
    ? { shift: 0, width: 0.7 }
    : { shift: ((i - (count - 1) / 2) * 0.8) / count, width: 0.68 / count };
/** Thin bars beside each other are only noise. Then a line with dots says more. */
export const barsFit = (count: number, steps: number, width: number) =>
  count === 1 || (width / Math.max(1, steps)) * besides(count, 0).width >= 3;

/** Whoever is in the graph keeps its colour when others come and go. */
export const coloursFor = (before: Map<string, number>, keys: string[]) => {
  const now = new Map(
    [...before].filter(([key]) => keys.includes(key)),
  );
  for (const key of keys) {
    if (now.has(key)) continue;
    const taken = [...now.values()];
    let colour = 0;
    while (taken.includes(colour)) colour++;
    now.set(key, colour);
  }
  return now;
};

type Kind = { reading: { id: string; unit: string; show: string }; history: Pick<History, "overTime"> };
/** What can share a scale goes in one graph. The others stand below each other, on the same times. */
export const graphsOf = <L extends Kind>(lines: L[]): L[][] => {
  const graphs = new Map<string, L[]>();
  for (const line of lines) {
    const { id, unit, show } = line.reading;
    // Two values without a unit, such as pH and a count, have nothing in common.
    const same = [unit || id.split(" ")[0], show === "bar", line.history.overTime].join(" ");
    graphs.set(same, [...(graphs.get(same) ?? []), line]);
  }
  return [...graphs.values()];
};

/** From the first to the last of all of them. */
export const spanOf = (histories: Pick<Points, "from" | "to">[]) => ({
  from: Math.min(...histories.map(({ from }) => from)),
  to: Math.max(...histories.map(({ to }) => to)),
});

/** A row for each step with a cell for each line, or for each reading when they aren't of the same moments. The newest first. */
export const rowsOf = (
  histories: Points[],
): { together: boolean; rows: { line: number; i: number }[][] } => {
  const [first, ...others] = histories;
  const together =
    !!first &&
    first.step !== "reading" &&
    others.every(
      ({ step, at }) => step === first.step && at.length === first.at.length && at[0] === first.at[0],
    );
  if (together) {
    const rows = first.at.map((_, i) =>
      histories.flatMap(({ value }, line) => (value[i] === null ? [] : [{ line, i }])),
    );
    return { together, rows: rows.filter((row) => row.length).reverse() };
  }
  const rows = histories
    .flatMap(({ at, value }, line) => at.flatMap((_, i) => (value[i] === null ? [] : [{ line, i }])))
    .sort((a, b) => histories[b.line].at[b.i] - histories[a.line].at[a.i])
    .map((one) => [one]);
  return { together, rows };
};

// ---------- words
const clocks = new Map<string, Intl.DateTimeFormat>();
const clock = (options: Intl.DateTimeFormatOptions, locale?: string) => {
  const key = JSON.stringify([locale, options]);
  let found = clocks.get(key);
  if (!found)
    clocks.set(key, (found = new Intl.DateTimeFormat(locale, options)));
  return found;
};
const HOURS = {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
} as const;

/** "Wednesday, December 30", "Dec 21 – 27, 2026", "December 2026" or "2026". Nothing for the latest. */
export const titleOf = (
  { range, on }: Pick<History, "range" | "on">,
  now: number,
  locale?: string,
) => {
  if (!on) return "";
  // The day itself is what counts here, and not a moment in it.
  const timeZone = "UTC";
  const start = Date.parse(on);
  const year = on.slice(0, 4) !== String(new Date(now).getUTCFullYear());
  if (range === "day")
    return clock(
      {
        timeZone,
        weekday: "long",
        day: "numeric",
        month: "long",
        ...(year && { year: "numeric" }),
      },
      locale,
    ).format(start);
  if (range === "week")
    return clock(
      { timeZone, day: "numeric", month: "short", year: "numeric" },
      locale,
    ).formatRange(start, start + 6 * DAY);
  return clock(
    {
      timeZone,
      year: "numeric",
      ...(range === "month" && { month: "long" }),
    },
    locale,
  ).format(start);
};

/** Which time one point is about. */
export const timeOf = (
  history: Points,
  i: number,
  timeZone: string,
  locale?: string,
) => {
  const start = history.at[i];
  const day = { timeZone, weekday: "short", day: "numeric", month: "short" } as const;
  if (history.step === "month")
    return clock({ timeZone, month: "long", year: "numeric" }, locale).format(start);
  if (history.step === "day")
    return clock({ ...day, ...(history.range === "year" && { year: "numeric" }) }, locale).format(start);
  if (history.step === "hour")
    return clock({ ...day, ...HOURS }, locale).formatRange(start, endOf(history, i));
  return clock({ ...(history.on ? {} : { weekday: "short" }), timeZone, ...HOURS }, locale).format(start);
};

// ---------- the scale of time
type Tick = { at: number; label: string };
const QUARTER = 15 * 60_000;
const partOf = (type: string, at: number, options: Intl.DateTimeFormatOptions) =>
  clock(options, "en-US")
    .formatToParts(at)
    .find((part) => part.type === type)?.value ?? "";

/** Where the days, months or hours start, in the zone. At most `room` of them. */
export const ticksOf = (
  history: Points,
  timeZone: string,
  room: number,
  locale?: string,
): Tick[] => {
  const { range, step, at, from, to } = history;
  const middle = (i: number) => (at[i] + endOf(history, i)) / 2;
  const some = (ticks: Tick[]) => {
    const every = Math.max(1, Math.ceil(ticks.length / Math.max(1, room)));
    return ticks.filter((_, i) => i % every === 0);
  };
  if (range === "day") {
    const every = [1, 2, 3, 6, 12].find((hours) => 24 / hours <= room) ?? 24;
    const ticks: Tick[] = [];
    for (let now = Math.ceil(from / QUARTER) * QUARTER; now <= to; now += QUARTER) {
      const label = clock({ timeZone, ...HOURS }, locale).format(now);
      const hour = Number(partOf("hour", now, { timeZone, ...HOURS }));
      if (partOf("minute", now, { timeZone, ...HOURS }) === "00" && hour % every === 0)
        ticks.push({ at: now, label });
    }
    return ticks;
  }
  if (step === "month")
    return some(
      at.map((start, i) => ({
        at: middle(i),
        label: clock({ timeZone, month: "short" }, locale).format(start),
      })),
    );
  // The first of each day, or of each month.
  const part = range === "year" ? "month" : "day";
  const starts = at.flatMap((start, i) => {
    const now = partOf(part, start, { timeZone, [part]: "numeric" });
    return i && now === partOf(part, at[i - 1], { timeZone, [part]: "numeric" })
      ? []
      : [i];
  });
  const label: Intl.DateTimeFormatOptions =
    range === "year"
      ? { month: "short" }
      : range === "week"
        ? { weekday: "short", day: "numeric" }
        : { day: "numeric", month: "short" };
  return some(
    starts.map((i) => ({
      at: step === "day" && range !== "year" ? middle(i) : at[i],
      label: clock({ timeZone, ...label }, locale).format(at[i]),
    })),
  );
};
