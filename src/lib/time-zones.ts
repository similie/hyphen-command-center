import type { Times } from "./preferences";

/** Every time zone the browser knows, by region. */
export const timeZones = (also?: string) => {
  const known = Intl.supportedValuesOf("timeZone");
  const all = [...new Set(["UTC", ...known, ...(also ? [also] : [])])].sort();
  const regions = new Map<string, { zone: string; place: string }[]>();
  for (const zone of all) {
    const [region, ...rest] = zone.split("/");
    const name = rest.length ? region : "UTC";
    const place = (rest.join(", ") || zone).replaceAll("_", " ");
    regions.set(name, [...(regions.get(name) ?? []), { zone, place }]);
  }
  return [...regions].map(([region, zones]) => ({ region, zones }));
};

export const ownTimeZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

/**
 * The zone to show a time in, for something at a place. Without a place, as in
 * a list with devices everywhere, somebody's own time is the only one that fits.
 */
export const zoneFor = (place: string | undefined, times?: Times | null) =>
  times === "utc"
    ? "UTC"
    : times === "mine" || !place
      ? ownTimeZone()
      : place;

export const timeIn = (
  timeZone: string,
  at: number,
  locale?: string,
  seconds = false,
) =>
  new Intl.DateTimeFormat(locale, {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    ...(seconds && { second: "2-digit" }),
    hourCycle: "h23",
  }).format(at);

/** "GMT+5:45", or "UTC" */
export const offsetIn = (timeZone: string, at: number) =>
  timeZone === "UTC"
    ? timeZone
    : (new Intl.DateTimeFormat("en", { timeZone, timeZoneName: "shortOffset" })
        .formatToParts(at)
        .find(({ type }) => type === "timeZoneName")?.value ?? "");

/** Where a device is: the zone of its site, or else its own clock. */
export const zoneOf = (site?: string, hours?: number | null) => {
  if (site) return site;
  if (hours === 0) return "UTC";
  if (!hours || hours < -12 || hours > 14) return ownTimeZone();
  // These names count the other way round, and only know whole hours.
  if (Number.isInteger(hours))
    return `Etc/GMT${hours > 0 ? "-" : "+"}${Math.abs(hours)}`;
  const minutes = Math.round(Math.abs(hours) * 60);
  const two = (part: number) => String(Math.trunc(part)).padStart(2, "0");
  const zone = `${hours > 0 ? "+" : "-"}${two(minutes / 60)}:${two(minutes % 60)}`;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return zone;
  } catch {
    // An older browser only knows places.
    return ownTimeZone();
  }
};

/** "3 minutes ago" */
export const ago = (then: string | number | Date, now: number, locale?: string) => {
  const seconds = Math.min(0, (+new Date(then) - now) / 1000);
  const steps = [
    ["day", 86_400],
    ["hour", 3600],
    ["minute", 60],
  ] as const;
  const [unit, size] = steps.find(([, size]) => -seconds >= size) ?? ["minute", 60];
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
    Math.trunc(seconds / size),
    unit,
  );
};
