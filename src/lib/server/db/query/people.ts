import {
  UserRoles,
  type ListedPerson,
  type PeopleList,
  type UUID,
} from "$lib/types";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  ilike,
  isNotNull,
  or,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { validate } from "uuid";
import { RegistrationTable, UserTable } from "../schema";
import { db } from "./db.server";

export const PEOPLE_ON_A_PAGE = 30;
export const PEOPLE_LISTS: PeopleList[] = [
  "waiting",
  "people",
  "invited",
  "blocked",
];

/** An account that was switched off before blocking was a role is blocked too. */
const BLOCKED = or(
  eq(UserTable.role, UserRoles.BLOCKED),
  eq(UserTable.active, false),
);
const WAITING = and(
  eq(UserTable.active, true),
  eq(UserTable.role, UserRoles.GUEST),
);
const PEOPLE = and(
  eq(UserTable.active, true),
  gt(UserTable.role, UserRoles.GUEST),
);
const INVITED = and(
  eq(RegistrationTable.active, true),
  isNotNull(RegistrationTable.linkHash),
);

/** Finds what was typed as it is: % and _ are no patterns. */
const has = (
  text: string,
  uid: typeof UserTable.uid | typeof RegistrationTable.uid,
  ...columns: Parameters<typeof ilike>[0][]
) =>
  text
    ? or(
        validate(text) ? eq(uid, text) : undefined,
        ...columns.map((column) =>
          ilike(column, `%${text.replace(/[\\%_]/g, "\\$&")}%`),
        ),
      )
    : undefined;

const accounts = async (
  where: SQL | undefined,
  at:
    | typeof UserTable.lastSeenAt
    | typeof UserTable.created_at
    | typeof UserTable.updated_at,
  order: SQL[],
  search: string,
  page: number,
) => {
  const wanted = and(
    where,
    has(
      search,
      UserTable.uid,
      UserTable.name,
      UserTable.email,
      UserTable.username,
    ),
  );
  const [found, [total]] = await Promise.all([
    db
      .select({
        uid: UserTable.uid,
        name: UserTable.name,
        email: UserTable.email,
        username: UserTable.username,
        role: UserTable.role,
        never: UserTable.resetPassword,
        at,
      })
      .from(UserTable)
      .where(wanted)
      .orderBy(...order, asc(UserTable.uid))
      .limit(PEOPLE_ON_A_PAGE)
      .offset((page - 1) * PEOPLE_ON_A_PAGE),
    db.select({ count: count() }).from(UserTable).where(wanted),
  ]);
  return {
    people: found.map(({ never, ...person }) => ({ ...person, started: !never })),
    ...total,
  };
};

const invitations = async (search: string, page: number) => {
  const inviter = alias(UserTable, "inviter");
  const wanted = and(
    INVITED,
    has(
      search,
      RegistrationTable.uid,
      RegistrationTable.name,
      RegistrationTable.email,
    ),
  );
  const [people, [total]] = await Promise.all([
    db
      .select({
        uid: RegistrationTable.uid,
        name: RegistrationTable.name,
        email: RegistrationTable.email,
        role: RegistrationTable.role,
        at: RegistrationTable.emailSent,
        until: RegistrationTable.expiresAt,
        invitedBy: inviter.name,
      })
      .from(RegistrationTable)
      .leftJoin(inviter, eq(inviter.uid, RegistrationTable.invitedBy))
      .where(wanted)
      .orderBy(desc(RegistrationTable.emailSent), asc(RegistrationTable.uid))
      .limit(PEOPLE_ON_A_PAGE)
      .offset((page - 1) * PEOPLE_ON_A_PAGE),
    db.select({ count: count() }).from(RegistrationTable).where(wanted),
  ]);
  return { people, ...total };
};

/** One page of one list. The names of the columns are chosen one by one. */
export const listPeople = async (list: PeopleList, search = "", page = 1) => {
  const { name, created_at, updated_at, lastSeenAt } = UserTable;
  const found = await {
    waiting: () => accounts(WAITING, created_at, [asc(created_at)], search, page),
    people: () => accounts(PEOPLE, lastSeenAt, [asc(name)], search, page),
    blocked: () => accounts(BLOCKED, updated_at, [desc(updated_at)], search, page),
    invited: () => invitations(search, page),
  }[list]();
  return found as unknown as { people: ListedPerson[]; count: number };
};

/** How many people somebody still has to let in. */
export const countWaiting = () => db.$count(UserTable, WAITING);

const SEEN_EVERY = 5 * 60_000;
const lately = new Map<string, number>();
/** Notes that someone is here. Not at every request, and never in its way. */
export const noteSeen = (uid: UUID, now = Date.now()) => {
  if (now - (lately.get(uid) ?? 0) < SEEN_EVERY) return;
  lately.set(uid, now);
  db.update(UserTable)
    // Without this it would count as a change to the person.
    .set({ lastSeenAt: new Date(now), updated_at: UserTable.updated_at as any })
    .where(eq(UserTable.uid, uid))
    .catch((e: any) => console.error("Last seen not saved:", e.message));
};
