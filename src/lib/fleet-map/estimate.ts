import type { HighlightDisplay } from "../api/ellipsies/types";
import { beside, upwards, type Box } from "./view.ts";

/** Red, green, blue, and how much of it. */
export type Colour = number[];
type Measured = {
  lat: number;
  lng: number;
  value: number;
  /** In degrees. */
  reach: number;
};
const MOST = 0.8;

/** From the lowest to the highest. What is drawn as bars counts from nothing. */
export const rangeOf = (
  values: number[],
  show: HighlightDisplay,
): [number, number] | undefined => {
  if (!values.length) return undefined;
  const all = show === "bar" ? [0, ...values] : values;
  return all.reduce(
    ([low, high], value) => [Math.min(low, value), Math.max(high, value)],
    [Infinity, -Infinity],
  );
};

export const shade = (ramp: Colour[], part: number): Colour => {
  const at = Math.max(0, Math.min(1, part)) * (ramp.length - 1);
  const from = ramp[Math.floor(at)];
  const to = ramp[Math.ceil(at)];
  return from.map((value, i) => value + (to[i] - value) * (at % 1));
};

/**
 * The pixels of a picture that covers this box. Between devices it is an
 * average, where the closest one counts the most. Where nothing was measured
 * the picture stays clear.
 */
export const estimate = (
  measured: Measured[],
  [west, south, east, north]: Box,
  { width, height }: { width: number; height: number },
  [low, high]: [number, number],
  ramp: Colour[],
) => {
  const weights = new Float32Array(width * height);
  const sums = new Float32Array(width * height);
  const top = upwards(north);
  const across = width / (east - west);
  const down = height / (top - upwards(south));
  const columns = new Float32Array(width);
  const add = (x: number, y: number, value: number, reach: number) => {
    const [rx, ry] = [reach * across, reach * down];
    const left = Math.max(0, Math.ceil(x - 3 * rx));
    const right = Math.min(width - 1, Math.floor(x + 3 * rx));
    const first = Math.max(0, Math.ceil(y - 3 * ry));
    const last = Math.min(height - 1, Math.floor(y + 3 * ry));
    // A round spot is one curve across times one curve down. That saves the
    // slow part for every single pixel.
    for (let i = left; i <= right; i++)
      columns[i] = Math.exp(-(((i - x) / rx) ** 2) / 2);
    for (let j = first; j <= last; j++) {
      const row = Math.exp(-(((j - y) / ry) ** 2) / 2);
      for (let i = left, at = j * width + left; i <= right; i++, at++) {
        const weight = row * columns[i];
        weights[at] += weight;
        sums[at] += weight * value;
      }
    }
  };
  for (const { lat, lng, value, reach } of measured) {
    const y = (top - upwards(lat)) * down - 0.5;
    const nearest = beside(lng, (west + east) / 2);
    // On a map of the whole world, a place at one edge is also at the other.
    for (const place of [nearest - 360, nearest, nearest + 360])
      add((place - west) * across - 0.5, y, value, reach);
  }
  const pixels = new Uint8ClampedArray(width * height * 4);
  weights.forEach((weight, i) => {
    if (weight < 0.012) return;
    const part = high > low ? (sums[i] / weight - low) / (high - low) : 0.5;
    const [red, green, blue, much = 1] = shade(ramp, part);
    pixels.set(
      [red, green, blue, 255 * MOST * much * Math.min(1, weight)],
      i * 4,
    );
  });
  return pixels;
};
