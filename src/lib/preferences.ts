/** How somebody wants to see things. It never changes what is stored or sent. */
export const THEMES = ["dark", "light"] as const;
/** Where the place is, where the person is, or UTC. */
export const TIMES = ["site", "mine", "utc"] as const;
/** "set" is as the highlight was set up. */
export const UNITS = ["set", "metric", "us"] as const;

export type Theme = (typeof THEMES)[number];
export type Times = (typeof TIMES)[number];
export type Units = (typeof UNITS)[number];
export type Preferences = {
  theme: Theme | null;
  times: Times | null;
  units: Units | null;
};

const ALLOWED: Record<keyof Preferences, readonly string[]> = {
  theme: THEMES,
  times: TIMES,
  units: UNITS,
};

/** What somebody chose, if all of it can be chosen. */
export const readPreferences = (
  body: unknown,
): Partial<Preferences> | undefined => {
  if (!body || typeof body !== "object" || Array.isArray(body)) return;
  const chosen = Object.entries(body);
  const valid = chosen.every(
    ([key, value]) =>
      Object.hasOwn(ALLOWED, key) &&
      ALLOWED[key as keyof Preferences].includes(value),
  );
  return chosen.length && valid ? Object.fromEntries(chosen) : undefined;
};
