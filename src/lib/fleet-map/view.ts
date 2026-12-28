import type { IDevice } from "../api/ellipsies/types";
import { isPlaced } from "../places.ts";

type Placed = Pick<IDevice, "lat" | "lng">;
/** West, south, east, north. East is above 180 when it goes across that line. */
export type Box = [number, number, number, number];

/** How many pixels wide the world is, at zoom level 0. */
const WORLD = 512;
/** Marks that are closer to each other than this, in pixels, are one. */
const APART = 70;
/** Close enough to show devices that share one place. */
const CLOSE = 9;

/** Latitude as the map draws it, on the same scale as longitude. */
export const upwards = (lat: number) => {
  const rad = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return (Math.log(Math.tan(Math.PI / 4 + rad / 2)) * 180) / Math.PI;
};

/** The smallest box around some places, the short way round the world. */
export const around = (places: Placed[]): Box | undefined => {
  const points = places.filter(isPlaced);
  if (!points.length) return undefined;
  const lngs = points
    .map(({ lng }) => (lng <= -180 ? lng + 360 : lng))
    .sort((a, b) => a - b);
  // The widest part without devices is what stays outside.
  let [start, widest] = [0, lngs[0] + 360 - lngs[lngs.length - 1]];
  lngs.forEach((lng, i) => {
    const gap = i ? lng - lngs[i - 1] : 0;
    if (gap > widest) [start, widest] = [i, gap];
  });
  const lats = points.map(({ lat }) => lat);
  const east = lngs[(start + lngs.length - 1) % lngs.length];
  return [
    lngs[start],
    Math.min(...lats),
    start ? east + 360 : east,
    Math.max(...lats),
  ];
};

/** The larger side of that box, in degrees on the map. */
const extent = (places: Placed[]) => {
  const box = around(places);
  if (!box) return 0;
  const [west, south, east, north] = box;
  return Math.max(east - west, upwards(north) - upwards(south));
};

/** Whether the devices of a site are too close together to tell apart. */
export const gathered = (places: Placed[], zoom: number) =>
  zoom < CLOSE && (extent(places) / 360) * WORLD * 2 ** zoom < APART;

/** How far, in degrees, what one of these devices measures says something. */
export const spreadOf = (places: Placed[]) =>
  Math.min(0.5, Math.max(0.12, extent(places)) * 0.19);

/** The copy of a place that is closest to this longitude. */
export const beside = (lng: number, other: number) =>
  lng + Math.round((other - lng) / 360) * 360;
