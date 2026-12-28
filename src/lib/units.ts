import { UNITS, type Units } from "./preferences.ts";
export { UNITS };

/**
 * Units somebody can have their own way. A highlight says which unit its
 * values are in, and people type that themselves, so anything that isn't here
 * stays as it is.
 */
type Conversion = {
  to: string;
  scale: number;
  offset?: number;
  /** How many decimals more it needs to say as much. */
  more?: number;
  /** And how many at least. */
  least?: number;
};
type System = Exclude<Units, "set">;

const INCH = 25.4;
const FOOT = 0.3048;
const MILE = 1.609344;
const INHG = 33.8639;
const PSI = 6.894757;
const GALLON = 3.785412;

const KNOWN: Record<System, Map<string, Conversion>> = {
  us: new Map<string, Conversion>([
    ["°C", { to: "°F", scale: 1.8, offset: 32 }],
    ["mm", { to: "in", scale: 1 / INCH, more: 1, least: 2 }],
    ["mm/h", { to: "in/h", scale: 1 / INCH, more: 1, least: 2 }],
    ["cm", { to: "in", scale: 10 / INCH, least: 1 }],
    ["m", { to: "ft", scale: 1 / FOOT }],
    ["km", { to: "mi", scale: 1 / MILE }],
    ["m/s", { to: "mph", scale: 3.6 / MILE }],
    ["km/h", { to: "mph", scale: 1 / MILE }],
    ["hPa", { to: "inHg", scale: 1 / INHG, more: 1, least: 2 }],
    ["kPa", { to: "inHg", scale: 10 / INHG, more: 1, least: 2 }],
    ["bar", { to: "psi", scale: 100 / PSI }],
    ["L", { to: "gal", scale: 1 / GALLON, least: 1 }],
    ["m³/s", { to: "ft³/s", scale: 1 / FOOT ** 3 }],
  ]),
  metric: new Map<string, Conversion>([
    ["°F", { to: "°C", scale: 1 / 1.8, offset: -32 / 1.8 }],
    ["in", { to: "mm", scale: INCH, more: -1 }],
    ["in/h", { to: "mm/h", scale: INCH, more: -1 }],
    ["ft", { to: "m", scale: FOOT, more: 1 }],
    ["mi", { to: "km", scale: MILE }],
    ["mph", { to: "km/h", scale: MILE }],
    ["inHg", { to: "hPa", scale: INHG, more: -1 }],
    ["psi", { to: "bar", scale: PSI / 100, more: 1, least: 2 }],
    ["gal", { to: "L", scale: GALLON }],
    ["ft³/s", { to: "m³/s", scale: FOOT ** 3, more: 1, least: 2 }],
  ]),
};

/** Other ways to type the same unit. Capitals matter: MM isn't mm. */
const SPELLINGS = new Map([
  ["degC", "°C"],
  ["Celsius", "°C"],
  ["celsius", "°C"],
  ["degF", "°F"],
  ["Fahrenheit", "°F"],
  ["fahrenheit", "°F"],
  ["mbar", "hPa"],
  ["mb", "hPa"],
  ["kph", "km/h"],
  ["kmh", "km/h"],
  ["mm/hr", "mm/h"],
  ["in/hr", "in/h"],
  ["inch", "in"],
  ["l", "L"],
  ["cms", "m³/s"],
  ["cfs", "ft³/s"],
]);
const plain = (unit: string) => {
  const typed = unit
    .replace(/\s+/g, "")
    .replace("º", "°")
    .replace(/^°([cf])$/, (_, letter: string) => `°${letter.toUpperCase()}`)
    .replace(/3(?=\/)/, "³");
  return SPELLINGS.get(typed) ?? typed;
};

const same = (value: number) => value;

/** The unit somebody sees, and what turns a value into it. */
export const inUnits = (
  { unit, decimals }: { unit: string; decimals: number },
  units: Units | null | undefined,
): { unit: string; decimals: number; of: (value: number) => number } => {
  const found =
    units && units !== "set" ? KNOWN[units].get(plain(unit)) : undefined;
  if (!found) return { unit, decimals, of: same };
  const { to, scale, offset = 0, more = 0, least = 0 } = found;
  return {
    unit: to,
    decimals: Math.max(least, decimals + more),
    of: (value) => value * scale + offset,
  };
};
