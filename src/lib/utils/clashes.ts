const text = (value: unknown) => String(value ?? "");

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
