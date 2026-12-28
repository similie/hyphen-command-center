import type { IDevice, ISite } from "$lib/api/ellipsies/types";

/** Distances on the globe, in kilometres. */
type Point = { lat: number; lng: number };
const RADIUS = 6371;
/** Devices this close to each other probably belong together. */
const TOGETHER = 60;

const rad = (degrees: number) => (degrees * Math.PI) / 180;
export const distance = (a: Point, b: Point) => {
  const across =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) *
      Math.cos(rad(b.lat)) *
      Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * RADIUS * Math.asin(Math.min(1, Math.sqrt(across)));
};

type Placed = Pick<IDevice, "lat" | "lng">;
export const isPlaced = <T extends Placed>(d: T): d is T & Point =>
  Number.isFinite(d.lat) && Number.isFinite(d.lng) && d.lat != null;

/** The middle of some places, also when they lie around the 180° line. */
export const middle = (places: Placed[]): Point | undefined => {
  const points = places.filter(isPlaced);
  if (!points.length) return undefined;
  let [x, y, z] = [0, 0, 0];
  for (const { lat, lng } of points) {
    x += Math.cos(rad(lat)) * Math.cos(rad(lng));
    y += Math.cos(rad(lat)) * Math.sin(rad(lng));
    z += Math.sin(rad(lat));
  }
  const degrees = (value: number) => (value * 180) / Math.PI;
  return {
    lat: degrees(Math.atan2(z, Math.hypot(x, y))),
    lng: degrees(Math.atan2(y, x)),
  };
};

export type Neighbours = {
  devices: IDevice[];
  /** How far apart the furthest two are. */
  span: number;
  near?: { site: ISite; km: number };
};

/** Devices without a site, put together with the ones close by. */
export const neighbours = (
  loose: IDevice[],
  sites: { site: ISite; devices: IDevice[] }[],
): Neighbours[] => {
  const groups: (IDevice & Point)[][] = [];
  for (const device of loose.filter(isPlaced)) {
    const close = groups.filter((group) =>
      group.some((other) => distance(device, other) <= TOGETHER),
    );
    for (const group of close) groups.splice(groups.indexOf(group), 1);
    groups.push([...close.flat(), device]);
  }
  const middles = sites.flatMap(({ site, devices }) => {
    const at = middle(devices);
    return at ? [{ site, at }] : [];
  });
  const placed = groups.map((devices) => {
    const [near] = middles
      .map(({ site, at }) => ({ site, km: distance(middle(devices)!, at) }))
      .sort((a, b) => a.km - b.km);
    const span = Math.max(
      0,
      ...devices.flatMap((a) => devices.map((b) => distance(a, b))),
    );
    return { devices: devices as IDevice[], span, near };
  });
  const nowhere = loose.filter((device) => !isPlaced(device));
  return [
    ...placed.sort((a, b) => b.devices.length - a.devices.length),
    ...nowhere.map((device) => ({ devices: [device], span: 0 })),
  ];
};

/** "8.600° S, 115.250° E" */
export const inDegrees = ({ lat, lng }: Point) =>
  [
    [lat, "N", "S"],
    [lng, "E", "W"],
  ]
    .map(
      ([value, more, less]) =>
        `${Math.abs(Number(value)).toFixed(3)}° ${Number(value) < 0 ? less : more}`,
    )
    .join(", ");
