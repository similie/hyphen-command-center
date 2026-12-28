import { isEmail, UserRoles, type UserModel } from "$lib";
import { error } from "@sveltejs/kit";

const text = (max: number) => (value: unknown) =>
  typeof value === "string" && !!value.trim() && value.length <= max;
const optionalText = (max: number) => (value: unknown) =>
  value === null || (typeof value === "string" && value.length <= max);
const flag = (value: unknown) => typeof value === "boolean";

type Checks = Partial<Record<keyof UserModel, (value: unknown) => boolean>>;

/** What people may change about themselves. */
const OWN: Checks = {
  name: text(150),
  username: text(150),
  phone: optionalText(25),
  avatar: optionalText(150),
  bio: optionalText(10_000),
  optOut: flag,
};

/** What a user manager may also change. */
const MANAGED: Checks = {
  ...OWN,
  email: (value) => text(150)(value) && isEmail((value as string).trim()),
  role: (value) =>
    Number.isInteger(value) &&
    (value as number) >= UserRoles.BLOCKED &&
    (value as number) <= UserRoles.ADMIN,
  active: flag,
};

/**
 * Takes the details someone may decide out of a request and leaves the rest,
 * because the forms send the whole person back.
 */
export const personFields = (
  body: unknown,
  managed: boolean,
): Partial<UserModel> => {
  const values = (body ?? {}) as Record<string, unknown>;
  const fields = Object.entries(managed ? MANAGED : OWN).filter(
    ([field]) => values[field] !== undefined,
  );
  for (const [field, valid] of fields) {
    if (!valid(values[field])) {
      throw error(400, `Invalid ${field}`);
    }
  }
  const chosen = Object.fromEntries(
    fields.map(([field]) => [field, values[field]]),
  ) as Partial<UserModel>;
  if (chosen.email) {
    // People sign in with it, and capitals don't make another mailbox.
    chosen.email = chosen.email.trim().toLowerCase();
  }
  return chosen;
};
