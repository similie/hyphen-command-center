import {
  boolean,
  index,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { UserTable } from "./user";

const moment = (name: string) => timestamp(name, { withTimezone: true });
const hash = (name: string) => varchar(name, { length: 64 });

/** Phones that stay signed in to the app. Each has a key, and only hashes of it are here. */
export const PhoneTable = pgTable(
  "phone",
  {
    uid: uuid("uid").notNull().defaultRandom().primaryKey(),
    person: uuid("person")
      .notNull()
      .references(() => UserTable.uid, { onDelete: "cascade" }),
    name: varchar("name", { length: 80 }).notNull(),
    /** Of the part that every key of this phone starts with. */
    startHash: hash("start_hash").notNull().unique(),
    /** Of the key it came with last. */
    usedHash: hash("used_hash"),
    /** Of the keys it got for that one. More than one when answers were lost. */
    givenHashes: hash("given_hashes").array().notNull(),
    /** Whether they proved that they can read their email. */
    code: boolean("code").notNull(),
    lastUsedAt: moment("last_used_at").notNull().defaultNow(),
    created_at: moment("created_at").notNull().defaultNow(),
  },
  (phone) => [index("phone_person").on(phone.person)],
);
