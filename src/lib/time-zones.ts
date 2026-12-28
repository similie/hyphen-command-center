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

export const timeIn = (timeZone: string, at: number, locale?: string) =>
  new Intl.DateTimeFormat(locale, {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(at);

/** "GMT+5:45" */
export const offsetIn = (timeZone: string, at: number) =>
  new Intl.DateTimeFormat("en", { timeZone, timeZoneName: "shortOffset" })
    .formatToParts(at)
    .find(({ type }) => type === "timeZoneName")?.value ?? "";
