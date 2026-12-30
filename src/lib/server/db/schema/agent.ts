import type { AgentRight } from "$lib/types";
import { pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { UserTable } from "./user";

/** Agents such as Claude. Each acts for the person who connected it. */
export const AgentTable = pgTable("agent", {
  uid: uuid("uid").notNull().defaultRandom().primaryKey(),
  name: varchar("name", { length: 80 }).notNull(),
  person: uuid("person")
    .notNull()
    .references(() => UserTable.uid, { onDelete: "cascade" }),
  /** SHA-256 of the key. Only the person who made it ever saw the key. */
  keyHash: varchar("key_hash", { length: 64 }).notNull().unique(),
  /** Its last characters, to tell two apart. */
  ending: varchar("ending", { length: 4 }).notNull(),
  /** What it may do with devices. */
  may: varchar("may", { length: 8 })
    .$type<AgentRight>()
    .notNull()
    .default("look"),
  /** Without them it is about the whole fleet. */
  sites: uuid("sites").array(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdateFn(() => new Date()),
});
