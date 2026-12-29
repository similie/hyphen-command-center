import type {
  ICommandDescription,
  IDeviceProfile,
  IHighlight,
  ISensor,
  ISite,
  LatestReading,
} from "$lib/api/ellipsies/types";
import { mainReading, readingsOf } from "../highlights.ts";
import type { Known } from "./check.ts";
import { nameOf } from "./pairing.ts";
import type { Nearby } from "./radio.ts";
import type { Visit, VisitChange, VisitOffset } from "./visit.ts";

/** One device in the bag, without its message, so that a big fleet fits too. */
export type Carried = Known & {
  heardAt?: string;
  main?: { label: string; value: number | null; unit: string; decimals: number };
};

/** What the phone takes along, so that it works without a signal. */
export type Bag = {
  devices: Carried[];
  sites: Pick<ISite, "id" | "name" | "timezone">[];
  highlights: IHighlight[];
  sensors: Pick<ISensor, "id" | "name">[];
  profiles: Pick<IDeviceProfile, "id" | "name" | "problems">[];
  commands: ICommandDescription[];
  /** The last one to each device, with its note. */
  visits: Visit[];
};

/** A phone can get lost. Without contact for this long it forgets the keys. */
export const KEEP_DAYS = 30;
export type Contact = {
  /** When the server last gave us the keys. */
  syncedAt: number;
  /** The latest moment this phone has known. */
  seen: number;
};

/** Turning the clock back doesn't make the keys last longer. */
export const seenAt = ({ seen }: Contact, now: number) => Math.max(seen, now);
export const isExpired = (contact: Contact, now: number) =>
  seenAt(contact, now) - contact.syncedAt > KEEP_DAYS * 24 * 60 * 60 * 1000;

export const carry = (
  { device, sensors, settings, message }: LatestReading,
  highlights: IHighlight[],
): Carried => {
  const { id, name, identity, profile, site, meta } = device;
  const picked = meta?.mainReading;
  const known = {
    device: { id, name, identity, profile, site, meta: picked && { mainReading: picked } },
    sensors: sensors.map(({ key, sensor }) => ({ key, sensor })),
    settings,
  } as Known;
  const main =
    message &&
    mainReading(readingsOf(known, highlights, message.content), picked);
  return {
    ...known,
    ...(message && { heardAt: message.receivedAt }),
    ...(main && {
      main: {
        label: main.label,
        value: main.value,
        unit: main.unit,
        decimals: main.decimals,
      },
    }),
  };
};

/** The devices in the bag that call themselves this. Nearly always one. */
export const calledSo = (devices: Carried[], name: string) =>
  devices.filter(({ device }) => nameOf(device.identity) === name);

/** The newest of each, the closest first. Those without a strength come last. */
export const nearest = (found: Nearby[]) =>
  [...new Map(found.map((one) => [one.name, one])).values()].sort(
    (a, b) => (b.strength ?? -999) - (a.strength ?? -999),
  );

/** A height that was set on the spot holds on this phone from that moment on. */
export const withOffset = (
  device: Carried,
  { key, parameter, to }: Pick<VisitOffset, "key" | "parameter" | "to">,
): Carried => {
  const mine = device.settings.find((one) => one.key === key);
  const others = device.settings.filter((one) => one !== mine);
  const overrides = {
    ...mine?.overrides,
    [parameter]: { ...mine?.overrides[parameter], offset: to },
  };
  return {
    ...device,
    settings: [
      ...others,
      { key, nickname: null, ...mine, overrides },
    ] as Carried["settings"],
  };
};

/** Heights that were set here, and that the server may not know yet. */
export const withVisits = (
  devices: Carried[],
  visits: { device: string; changes: VisitChange[] }[],
) =>
  visits.reduce(
    (all, { device, changes }) =>
      all.map((one) =>
        one.device.id === device
          ? changes.reduce(
              (now, change) =>
                change.kind === "offset" ? withOffset(now, change) : now,
              one,
            )
          : one,
      ),
    devices,
  );
