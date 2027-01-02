import type { IDevice, ISite, LatestReading } from "./api/ellipsies/types";
import { isSending, type State } from "./fleet-map/replay.ts";
import { contentOf, kindOf } from "./messages.ts";
import type { FireHoseEvent, SocketMessage } from "./types";

/** In the address, for the devices that are in no site. */
export const NO_SITE = "none";

/** What the page can show, and how that is called. "" is every device. */
export const SHOWS = [
  { value: "", label: "All" },
  { value: "online", label: "Online" },
  { value: "offline", label: "Offline" },
  { value: "problems", label: "Needs a look" },
  { value: "new", label: "New" },
] as const;
export const SORTS = [
  { value: "", label: "Last heard" },
  { value: "name", label: "Name" },
] as const;

type Listed = {
  device: IDevice;
  state: State;
  /** Also of a device that is offline. */
  problem: boolean;
};
export type Ask = { search: string; site: string; show: string; sort: string };

const FITS: Record<string, (row: Listed) => boolean> = {
  online: ({ state }) => isSending(state),
  offline: ({ state }) => state === "offline",
  problems: ({ problem }) => problem,
  new: ({ state }) => state === "new",
};

const byName = (a: Listed, b: Listed) =>
  (a.device.name ?? "").localeCompare(b.device.name ?? "");
const heard = ({ device }: Listed) =>
  device.lastTouched ? +new Date(device.lastTouched) : 0;

export const listed = <Row extends Listed>(
  rows: Row[],
  { search, site, show, sort }: Ask,
  sites: ISite["id"][],
): Row[] => {
  const words = search.trim().toLowerCase();
  const fits = Object.hasOwn(FITS, show) ? FITS[show] : () => true;
  return rows
    .filter(
      (row) =>
        fits(row) &&
        (!site ||
          (site === NO_SITE
            ? !sites.some((id) => id === row.device.site)
            : row.device.site === site)) &&
        [row.device.name, row.device.notes, row.device.identity].some((text) =>
          (text ?? "").toLowerCase().includes(words),
        ),
    )
    .sort((a, b) =>
      sort === "name" ? byName(a, b) : heard(b) - heard(a) || byName(a, b),
    );
};

export type Events = Map<string, SocketMessage<FireHoseEvent>[]>;

const withEvent = (
  one: LatestReading,
  { topic, message, device }: SocketMessage<FireHoseEvent>,
): LatestReading => {
  const { lastTouched, name, lat, lng, elevation, site, profile } = device!;
  const changed = {
    ...one,
    device: { ...one.device, lastTouched, name, lat, lng, elevation, site, profile },
  };
  if (kindOf(topic) !== "reading") return changed;
  const receivedAt = new Date().toISOString();
  return {
    ...changed,
    message: { topic, receivedAt, ...contentOf(topic, String(message)) },
  };
};

/** The last readings, with what the devices sent since. */
export const withEvents = (latest: LatestReading[], events: Events) =>
  latest.map((one) =>
    (events.get(String(one.device.id)) ?? []).reduce(withEvent, one),
  );
