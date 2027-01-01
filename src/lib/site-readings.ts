import type { IDevice, IHighlight } from "$lib/api/ellipsies/types";
import type { Reading } from "./highlights.ts";

/** One value of one device. */
export type SiteLine = {
  /** The same for the same place in the list of a device, whichever value somebody looks at. */
  key: string;
  device: string;
  /** "North field", or "North field, 40 cm deep" when it measures this more than once. */
  label: string;
  reading: Reading;
};
export type SiteValue = { id: string; name: string; lines: SiteLine[] };
type Here = {
  device: Pick<IDevice, "id" | "name">;
  readings: Reading[];
};

const which = ({ label }: Reading, name: string) =>
  label === name ? "" : label.startsWith(`${name}, `) ? label.slice(name.length) : `, ${label}`;

/** What the devices of a site measure, and which of them. What most of them have comes first. */
export const valuesOf = (
  here: Here[],
  highlights: Pick<IHighlight, "id" | "name" | "show" | "position">[],
): SiteValue[] =>
  [...highlights]
    .sort((a, b) => a.position - b.position)
    .flatMap(({ id, name, show }) => {
      if (show === "number") return [];
      const lines = here.flatMap(({ device, readings }) => {
        const mine = readings.filter(({ highlight }) => highlight === String(id));
        return mine.map((reading, i) => ({
          key: `${device.id} ${i}`,
          device: String(device.id),
          label: device.name + (mine.length > 1 ? which(reading, name) : ""),
          // One device can show it in another way, and here they are together.
          reading: { ...reading, show },
        }));
      });
      // Every device of a profile could send it. Somebody has to do so.
      const used = lines.some(({ reading }) => reading.sensorKey || reading.state !== "missing");
      return used ? [{ id: String(id), name, lines }] : [];
    })
    .map((value, i) => ({ value, i, devices: new Set(value.lines.map(({ device }) => device)).size }))
    .sort((a, b) => b.devices - a.devices || a.i - b.i)
    .map(({ value }) => value);

/** Which lines to begin with: those that measure it now. They stay in their own order. */
export const firstLines = (lines: SiteLine[], most: number, hidden: Set<string>) => {
  const rank = ({ reading }: SiteLine) => (reading.state === "ok" ? 0 : reading.state === "missing" ? 2 : 1);
  const picked = lines
    .filter(({ key }) => !hidden.has(key))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, most);
  return lines.filter((line) => picked.includes(line)).map(({ key }) => key);
};
