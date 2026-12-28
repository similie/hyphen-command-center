/** The database gives the fields of a list back in its own order. */
const inOrder = (_: string, value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(
        Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)),
      )
    : value;
const text = (value: unknown) =>
  typeof value === "object" && value
    ? JSON.stringify(value, inOrder)
    : String(value ?? "");

/** Only the fields that differ from what was read. */
export const changesTo = <T extends object>(before: T, ours: Partial<T>) =>
  Object.fromEntries(
    Object.entries(ours).filter(
      ([field, value]) => text(value) !== text(before[field as keyof T]),
    ),
  ) as Partial<T>;

/**
 * The fields that someone else changed since `before` was read, into something
 * other than what we are about to save.
 */
export const clashes = <T extends object>(
  before: T,
  ours: Partial<T>,
  now: T,
) =>
  (Object.keys(ours) as (keyof T)[]).filter(
    (field) =>
      text(before[field]) !== text(now[field]) &&
      text(ours[field]) !== text(now[field]),
  );
