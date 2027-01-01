import type { HighlightDisplay } from "$lib/api/ellipsies/types";
import type { History } from "./history.ts";

/** What people without an account see of a device. The API says it in `public-pages.ts`. */
export type ShownReading = {
  /** Only good on this page. */
  id: string;
  name: string;
  unit: string;
  decimals: number;
  show: HighlightDisplay;
  value: number | null;
  /** When it was measured. Null when nothing is known. */
  at: number | null;
};
export type ShownPage = {
  title: string;
  about: string | null;
  zone: string;
  heard: number | null;
  silent: boolean;
  readings: ShownReading[];
};
export type ShownHistory = Omit<History, "device" | "reading">;

/** What an admin set up. */
export type PageSettings = {
  /** The end of the link. Null when there is none yet. */
  key: string | null;
  open: boolean;
  title: string;
  about: string | null;
  readings: { id: string; name?: string }[];
};
export const MOST_READINGS = 12;

export const pageAddress = (site: string, key: string) => `${site}/public/${key}`;

const HOUR = 60 * 60_000;
/** A value that is much older than the last sign of the device needs its own time. */
export const isOld = ({ at }: ShownReading, heard: number | null) =>
  at !== null && heard !== null && heard - at > HOUR;

/** One with the same content in another place. Nothing happens at the ends. */
export const moved = <T>(list: T[], from: number, by: 1 | -1): T[] => {
  const to = from + by;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
};
