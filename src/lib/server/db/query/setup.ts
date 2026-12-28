import { UserRoles, type SiteConfig, type UserModel } from "$lib/types";
import { error } from "@sveltejs/kit";
import { eq, sql } from "drizzle-orm";
import { randomInt, timingSafeEqual } from "node:crypto";
import { ConfigTable, UserTable } from "../schema";
import { toHash } from "$lib/server/utils/security";
import { ConfigQuery, SITE_KEY } from "./config";
import { db } from "./db.server";

/**
 * A new install has nobody. The first person sets it up and is its admin. That
 * page is open to anyone who finds the address, so it asks for a code that is
 * only in the server's log.
 */
// Without the ones that look like each other, 0 and O or 1, I and L.
const LETTERS = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
const LENGTH = 12;
let code = "";

/** Another one every time the server starts. The earlier one stops working. */
export const newSetupCode = () => {
  code = Array.from({ length: LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join("");
  return code.replace(/.{4}(?=.)/g, "$&-");
};

const isSetupCode = (typed: unknown) => {
  if (!code || typeof typed !== "string" || typed.length > 50) return false;
  const given = Buffer.from(typed.toUpperCase().replace(/[^A-Z0-9]/g, ""));
  const real = Buffer.from(code);
  return given.length === real.length && timingSafeEqual(given, real);
};

let somebody = false;
/**
 * Whether nobody is here yet. Once somebody is, it stays no until the server
 * starts again, also when a database is emptied by mistake.
 */
export const isNewInstall = async () => {
  somebody ||= (await db.$count(UserTable)) > 0;
  return !somebody;
};

const DONE = "This install has an admin already";

export type FirstAdmin = Pick<
  UserModel,
  "name" | "email" | "username" | "password"
> &
  Pick<SiteConfig, "siteName" | "applicationURL">;

/** Refuses anybody who can't set this install up. */
export const mayUseSetup = async (typed: unknown) => {
  if (!(await isNewInstall())) throw error(409, DONE);
  if (!isSetupCode(typed)) {
    throw error(403, "That isn't the code in the server's log");
  }
};

/** Makes the first person the admin. Of several at once, one succeeds. */
export const setUp = async ({
  siteName,
  applicationURL,
  password,
  ...person
}: FirstAdmin) => {
  const hashed = await toHash(password!);
  const made = await db.transaction(async (tx) => {
    // Nobody else can be added in the meantime, by any way in.
    await tx.execute(sql`lock table ${UserTable} in share row exclusive mode`);
    if (await tx.$count(UserTable)) throw error(409, DONE);
    const [user] = await tx
      .insert(UserTable)
      .values({
        ...person,
        password: hashed,
        resetPassword: false,
        role: UserRoles.ADMIN,
        active: true,
      })
      .returning();
    const [config] = await tx
      .update(ConfigTable)
      .set({ siteName, applicationURL })
      .where(eq(ConfigTable.key, SITE_KEY))
      .returning();
    return { user: user as unknown as UserModel, config: config as SiteConfig };
  });
  somebody = true;
  code = "";
  await ConfigQuery.remember(made.config);
  delete made.user.password;
  return made.user;
};
