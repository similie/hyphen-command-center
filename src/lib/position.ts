import type { IDevice } from "./api/ellipsies/types";
import type { Stage } from "./commands.ts";

/** The function of HyphenOS that looks for it. */
export const GET_POSITION = "getPosition";

/** What a device says after it looked, in every heartbeat until it restarts. */
export type SaidPlace = {
  /** In seconds since 1970. Missing when it has no clock yet. */
  at?: number;
  /** Only there when it isn't. */
  found?: false;
  lat?: number;
  lng?: number;
  /** Metres above the sea. */
  alt?: number;
  /** The same from too few satellites. It waits until somebody accepts it. */
  rough?: number;
  /** How many satellites it heard. */
  sat?: number;
};

type Placed = Pick<IDevice, "lat" | "lng" | "meta">;
/** What is known of the place on the map, when the device found it itself. Not after somebody moved it. */
export const measured = ({ lat, lng, meta }: Placed) => {
  const place = meta?.position as SaidPlace | undefined;
  return place?.at && lat != null && place.lat === lat && place.lng === lng
    ? {
        at: new Date(place.at * 1000).toISOString(),
        satellites: place.sat,
        elevation: place.alt,
        rough: place.rough,
      }
    : undefined;
};

/**
 * How high a device stands, and whether GPS says so. That can be metres off, so
 * when somebody typed in another height, what GPS measured here comes along.
 */
export const heightOf = (device: Placed & Pick<IDevice, "elevation">) => {
  const { elevation } = device;
  if (elevation == null) return undefined;
  const { alt, rough } = device.meta?.position ?? {};
  if (elevation === alt || elevation === rough) return { metres: elevation, byGps: true };
  return { metres: elevation, byGps: false, measured: measured(device)?.elevation };
};

/** Whether a heartbeat has a place that isn't on the map yet. */
export const isNewPlace = ({ meta }: Pick<IDevice, "meta">, said?: SaidPlace | null) =>
  !!said?.at && said.lat !== undefined && said.at > (meta?.position?.at ?? 0);

const MINUTE = 60_000;
/** It looks for three minutes, and its news needs a moment. */
const LOOKS_FOR = 4 * MINUTE;

export type Search =
  | "looking"
  | "found"
  /** It had no view of the sky, or has no antenna. */
  | "nothing"
  /** It should have said something by now. */
  | "silent";

/** How far a device got, after it answered that it looks. */
export const searchOf = (
  { stage, sentAt }: { stage: Stage; sentAt: string | null },
  heartbeat: { createdAt?: unknown; sys?: { gps?: SaidPlace | null } | null } | undefined,
  now: number,
): Search | undefined => {
  const sent = Date.parse(sentAt ?? "");
  if (Number.isNaN(sent)) return undefined;
  const gps = heartbeat?.sys?.gps;
  // Its clock and ours are never quite the same.
  const at = gps?.at ? gps.at * 1000 : Date.parse(String(heartbeat?.createdAt));
  if (gps && at > sent - MINUTE / 6) return gps.found === false ? "nothing" : "found";
  if (stage !== "confirmed" && stage !== "answered") return undefined;
  return now - sent < LOOKS_FOR ? "looking" : "silent";
};
