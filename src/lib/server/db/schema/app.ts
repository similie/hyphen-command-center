import type { AppRight } from "$lib/types";
import {
  boolean,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { UserTable } from "./user";

const moment = (name: string) => timestamp(name, { withTimezone: true });

/**
 * Programs that work with the fleet by themselves, day and night. They belong
 * to the install and not to a person, so a key goes on working when whoever
 * made it leaves.
 */
export const AppTable = pgTable("app", {
  uid: uuid("uid").notNull().defaultRandom().primaryKey(),
  name: varchar("name", { length: 80 }).notNull(),
  /** Which admin made it, as long as they are here. */
  madeBy: uuid("made_by").references(() => UserTable.uid, {
    onDelete: "set null",
  }),
  /** SHA-256 of the key. Only the admin who made it ever saw the key. */
  keyHash: varchar("key_hash", { length: 64 }).notNull().unique(),
  /** Its last characters, to tell two apart. */
  ending: varchar("ending", { length: 4 }).notNull(),
  may: varchar("may", { length: 8 }).$type<AppRight>().notNull().default("read"),
  /** Without them it is about the whole fleet. */
  sites: uuid("sites").array(),
  /** It gets no answer, until an admin lets it in again. */
  paused: boolean("paused").notNull().default(false),
  expiresAt: moment("expires_at"),
  lastUsedAt: moment("last_used_at"),
  created_at: moment("created_at").notNull().defaultNow(),
  updated_at: moment("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdateFn(() => new Date()),
});
