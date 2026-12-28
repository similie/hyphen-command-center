/**
 * The coasts and borders of the world, from Natural Earth (public domain).
 * They come with the app, so there is a map where no other map loads. Each
 * line is a first point and then steps, in fiftieths of a degree.
 */
export type Packed = { land: number[][]; borders: number[][] };
type Position = [number, number];

const unpack = (steps: number[]) => {
  const points: Position[] = [];
  let [lng, lat] = [0, 0];
  for (let i = 0; i < steps.length; i += 2) {
    lng += steps[i];
    lat += steps[i + 1];
    points.push([lng / 50, lat / 50]);
  }
  return points;
};
const closed = (ring: Position[]) => {
  const [first, last] = [ring[0], ring[ring.length - 1]];
  const whole = first[0] === last[0] && first[1] === last[1];
  return whole ? ring : [...ring, first];
};
const collection = <F>(features: F[]) => ({
  type: "FeatureCollection" as const,
  features,
});

export const landOf = ({ land }: Packed) =>
  collection(
    land.map((steps) => ({
      type: "Feature" as const,
      properties: {},
      geometry: {
        type: "Polygon" as const,
        coordinates: [closed(unpack(steps))],
      },
    })),
  );

/** Land that goes on across 180° is cut there. That cut isn't a coast. */
const withoutCuts = (ring: Position[]) => {
  const parts: Position[][] = [[]];
  ring.forEach((point, i) => {
    const cut =
      i > 0 && Math.abs(point[0]) === 180 && Math.abs(ring[i - 1][0]) === 180;
    if (cut) parts.push([]);
    parts[parts.length - 1].push(point);
  });
  return parts.filter(({ length }) => length > 1);
};

export const bordersOf = ({ land, borders }: Packed) => {
  const line = (kind: "coast" | "border") => (coordinates: Position[]) => ({
    type: "Feature" as const,
    properties: { kind },
    geometry: { type: "LineString" as const, coordinates },
  });
  return collection([
    ...land
      .flatMap((steps) => withoutCuts(closed(unpack(steps))))
      .map(line("coast")),
    ...borders.map(unpack).map(line("border")),
  ]);
};
