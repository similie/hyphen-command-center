import type { AgentRight, AgentSettings } from "$lib/types";
import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { UserTable } from "./user";

const moment = (name: string) => timestamp(name, { withTimezone: true });

/** Programs that agents run in, such as Claude. They ask a person to let them in. */
export const AgentProgramTable = pgTable("agent_program", {
  /** This is its client ID. */
  uid: uuid("uid").notNull().defaultRandom().primaryKey(),
  /** What it calls itself. Anybody can choose any name. */
  name: varchar("name", { length: 80 }).notNull(),
  /** Who made its client ID here. Nobody, when the program asked for one itself. */
  person: uuid("person").references(() => UserTable.uid, {
    onDelete: "set null",
  }),
  /** SHA-256 of its secret, if it can keep one. */
  secretHash: varchar("secret_hash", { length: 64 }),
  /** Where people are sent back to, and nowhere else. */
  addresses: text("addresses").array().notNull(),
  usedAt: moment("used_at"),
  created_at: moment("created_at").notNull().defaultNow(),
});

/** Agents such as Claude. Each acts for the person who connected it. */
export const AgentTable = pgTable("agent", {
  uid: uuid("uid").notNull().defaultRandom().primaryKey(),
  name: varchar("name", { length: 80 }).notNull(),
  person: uuid("person")
    .notNull()
    .references(() => UserTable.uid, { onDelete: "cascade" }),
  /** The program it signs in from. Without one it has a key. */
  program: uuid("program").references(() => AgentProgramTable.uid, {
    onDelete: "cascade",
  }),
  /** SHA-256 of the key. Only the person who made it ever saw the key. */
  keyHash: varchar("key_hash", { length: 64 }).unique(),
  /** Its last characters, to tell two apart. */
  ending: varchar("ending", { length: 4 }),
  /** What it may do with devices. */
  may: varchar("may", { length: 8 })
    .$type<AgentRight>()
    .notNull()
    .default("look"),
  /** Without them it is about the whole fleet. */
  sites: uuid("sites").array(),
  expiresAt: moment("expires_at"),
  lastUsedAt: moment("last_used_at"),
  created_at: moment("created_at").notNull().defaultNow(),
  updated_at: moment("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdateFn(() => new Date()),
}, (agent) => [
  // Letting the same program in again changes what is there.
  uniqueIndex("agent_person_program").on(agent.person, agent.program),
]);

/** What somebody said yes to, until the program picks it up. That takes seconds. */
export const AgentCodeTable = pgTable("agent_code", {
  hash: varchar("hash", { length: 64 }).primaryKey(),
  program: uuid("program")
    .notNull()
    .references(() => AgentProgramTable.uid, { onDelete: "cascade" }),
  person: uuid("person")
    .notNull()
    .references(() => UserTable.uid, { onDelete: "cascade" }),
  address: text("address").notNull(),
  /** Only the program that asked knows what this was made from. */
  challenge: varchar("challenge", { length: 43 }).notNull(),
  settings: jsonb("settings")
    .$type<AgentSettings & { expiresAt: string | null }>()
    .notNull(),
  expiresAt: moment("expires_at").notNull(),
  usedAt: moment("used_at"),
});

/** What a program comes in with after somebody let it in. It gets new ones by itself. */
export const AgentTokenTable = pgTable(
  "agent_token",
  {
    hash: varchar("hash", { length: 64 }).primaryKey(),
    agent: uuid("agent")
      .notNull()
      .references(() => AgentTable.uid, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 7 }).$type<"access" | "refresh">().notNull(),
    /** The hash of the one it was exchanged for. */
    from: varchar("from_hash", { length: 64 }),
    /** One to get new ones with works as long as the agent does. */
    expiresAt: moment("expires_at"),
    usedAt: moment("used_at"),
    created_at: moment("created_at").notNull().defaultNow(),
  },
  (token) => [index("agent_token_agent").on(token.agent)],
);
