import {
  KEY_LASTS,
  LONGEST_NAME,
  MOST_AGENTS,
  MOST_SITES,
  RIGHTS,
} from "$lib/agents";
import { hashOf } from "$lib/server/utils/security";
import {
  UserRoles,
  type AgentRight,
  type AgentSettings,
  type ConnectedAgent,
  type ListedAgent,
  type NewAgent,
  type UserModel,
  type UUID,
} from "$lib/types";
import { error, type RequestEvent } from "@sveltejs/kit";
import { and, desc, eq, exists, gt, isNull, or, sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { validate } from "uuid";
import {
  AgentProgramTable,
  AgentTable,
  AgentTokenTable,
  UserTable,
} from "../schema";
import { db } from "./db.server";
import { UserQuery } from "./user";

const DAY = 24 * 60 * 60_000;
/** Such a key is easy to recognise when somebody publishes one by accident. */
const START = "hyphen_";
/** One that signs in from a program has "a_" there, see agent-program.ts. */
const KEY = new RegExp(`^${START}(a_)?[\\w-]{43}$`);

export const mayHaveOne = ({ active, role }: { active: boolean; role: number }) =>
  active && role >= UserRoles.MANAGER;

/**
 * The person of this request, as the database has them now. A session can be
 * older than the database, after a backup was put back. Then it is forgotten,
 * and they sign in again.
 */
export const personHere = async (event: RequestEvent) => {
  const session = await event.locals.auth();
  if (!session) return null;
  const [now] = await db
    .select({ active: UserTable.active, role: UserTable.role })
    .from(UserTable)
    .where(eq(UserTable.uid, session.uid));
  if (now?.active) return { ...session.user, role: now.role };
  UserQuery.forgetSession(event);
  return null;
};

/** That person, if they may connect agents. */
export const agentOwner = async (event: RequestEvent) => {
  const person = await personHere(event);
  if (!person || !(person.role >= UserRoles.MANAGER)) {
    throw error(401, "Unauthorized");
  }
  return person;
};

/** One to get new access with, that nobody used yet. */
const waysIn = db
  .select({ hash: AgentTokenTable.hash })
  .from(AgentTokenTable)
  .where(
    and(
      eq(AgentTokenTable.agent, AgentTable.uid),
      eq(AgentTokenTable.kind, "refresh"),
      isNull(AgentTokenTable.usedAt),
    ),
  );

/** Everything but the hash of the key. */
const COLUMNS = {
  uid: AgentTable.uid,
  name: AgentTable.name,
  person: { uid: UserTable.uid, name: UserTable.name },
  may: AgentTable.may,
  sites: AgentTable.sites,
  ending: AgentTable.ending,
  program: AgentProgramTable.name,
  signedIn: sql<boolean>`${exists(waysIn)}`,
  expiresAt: AgentTable.expiresAt,
  lastUsedAt: AgentTable.lastUsedAt,
  createdAt: AgentTable.created_at,
};

/** Whoever manages people sees every agent, and others their own. */
const visibleTo = ({ uid, role }: UserModel) =>
  role >= UserRoles.USER_MANAGER ? undefined : eq(AgentTable.person, uid);

export const listAgents = async (viewer: UserModel, uid?: UUID) => {
  const found = await db
    .select({ ...COLUMNS, active: UserTable.active, role: UserTable.role })
    .from(AgentTable)
    .innerJoin(UserTable, eq(UserTable.uid, AgentTable.person))
    .leftJoin(AgentProgramTable, eq(AgentProgramTable.uid, AgentTable.program))
    .where(and(visibleTo(viewer), uid && eq(AgentTable.uid, uid)))
    .orderBy(desc(AgentTable.created_at), AgentTable.uid);
  return found.map(({ active, role, ...agent }) => ({
    ...agent,
    allowed: mayHaveOne({ active, role }),
  })) as unknown as ListedAgent[];
};

const settingsIn = (body: unknown): AgentSettings => {
  const { name, may, sites } = (body ?? {}) as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim() || name.trim().length > LONGEST_NAME) {
    throw error(400, "Fill in a name");
  }
  if (!RIGHTS.some(({ value }) => value === may)) {
    throw error(400, "Choose what it may do");
  }
  const some = Array.isArray(sites) && sites.length > 0 && sites.length <= MOST_SITES;
  if (sites !== null && !(some && sites.every((id) => typeof id === "string" && validate(id)))) {
    throw error(400, "Choose the whole fleet or at least one site");
  }
  return {
    name: name.trim(),
    may: may as AgentRight,
    sites: sites && ([...new Set(sites as UUID[])] as UUID[]),
  };
};

export const newSettings = (body: unknown): NewAgent => {
  const settings = settingsIn(body);
  const { days } = body as Record<string, unknown>;
  if (!KEY_LASTS.some((one) => one.days === days)) {
    throw error(400, "Choose how long the key works");
  }
  return { ...settings, days: days as number | null };
};

/** Those of one person. */
export const agentsOf = async (person: unknown) => {
  if (typeof person !== "string" || !validate(person)) return [];
  const found = await db
    .select({ uid: AgentTable.uid })
    .from(AgentTable)
    .where(eq(AgentTable.person, person));
  return found.map(({ uid }) => uid);
};

/** Stops somebody who has many already. */
export const roomFor = async (person: UserModel) => {
  if ((await db.$count(AgentTable, eq(AgentTable.person, person.uid))) >= MOST_AGENTS) {
    throw error(409, "You have many agents already. End one that you don't use any more");
  }
};

/** Makes the key of a new agent. This is the only time that anybody sees it. */
export const connectAgent = async (
  person: UserModel,
  body: unknown,
): Promise<ConnectedAgent> => {
  const { name, may, sites, days } = newSettings(body);
  await roomFor(person);
  const key = START + randomBytes(32).toString("base64url");
  const [{ uid }] = await db
    .insert(AgentTable)
    .values({
      name,
      may,
      sites,
      person: person.uid,
      keyHash: hashOf(key),
      ending: key.slice(-4),
      expiresAt: days ? new Date(Date.now() + days * DAY) : null,
    })
    .returning({ uid: AgentTable.uid });
  const [agent] = await listAgents(person, uid as UUID);
  return { agent, key };
};

const placeOf = (right: AgentRight) =>
  RIGHTS.findIndex(({ value }) => value === right);

/**
 * It acts for its person, so nobody else gives it more. `less` when it could
 * do something before that it can't any more.
 */
export const changeAgent = async (
  person: UserModel,
  uid: unknown,
  body: unknown,
  more: { expiresAt?: Date | null } = {},
) => {
  const settings = settingsIn(body);
  const [before] =
    typeof uid === "string" && validate(uid)
      ? (await listAgents(person, uid as UUID)).filter((one) => one.person.uid === person.uid)
      : [];
  if (!before) throw error(404, "This agent was ended already");
  await db
    .update(AgentTable)
    .set({ ...settings, ...more })
    .where(eq(AgentTable.uid, before.uid));
  const { may, sites } = settings;
  const [agent] = await listAgents(person, uid as UUID);
  if (!agent) throw error(404, "This agent was ended already");
  return {
    agent,
    less:
      placeOf(may) < placeOf(before.may) ||
      (!!sites && (!before.sites || before.sites.some((id) => !sites.includes(id as UUID)))),
  };
};

/** Its key stops working at once. */
export const endAgent = async (viewer: UserModel, uid: unknown) => {
  const [ended] =
    typeof uid === "string" && validate(uid)
      ? await db
          .delete(AgentTable)
          .where(and(eq(AgentTable.uid, uid), visibleTo(viewer)))
          .returning({ uid: AgentTable.uid })
      : [];
  if (!ended) throw error(404, "This agent was ended already");
  return ended;
};

/** The agent of a key or an access token that still works, with its person as they are now. */
export const agentBehind = async (key: string | undefined) => {
  if (!key || !KEY.test(key)) return undefined;
  const hash = hashOf(key);
  const [found] = await db
    .select({
      uid: AgentTable.uid,
      name: AgentTable.name,
      may: AgentTable.may,
      sites: AgentTable.sites,
      ended: sql<boolean>`coalesce(${AgentTable.expiresAt} <= now(), false)`,
      token: AgentTokenTable.hash,
      usedAt: AgentTokenTable.usedAt,
      person: {
        uid: UserTable.uid,
        name: UserTable.name,
        role: UserTable.role,
        active: UserTable.active,
      },
    })
    .from(AgentTable)
    .innerJoin(UserTable, eq(UserTable.uid, AgentTable.person))
    .leftJoin(
      AgentTokenTable,
      and(
        eq(AgentTokenTable.hash, hash),
        eq(AgentTokenTable.agent, AgentTable.uid),
        eq(AgentTokenTable.kind, "access"),
        gt(AgentTokenTable.expiresAt, sql`now()`),
      ),
    )
    .where(or(eq(AgentTable.keyHash, hash), eq(AgentTokenTable.hash, hash)));
  if (!found || found.ended) return undefined;
  if (found.token && !found.usedAt) {
    // It arrived, so what it was exchanged for has no use any more.
    await db
      .update(AgentTokenTable)
      .set({ usedAt: new Date() })
      .where(eq(AgentTokenTable.hash, hash));
  }
  return { ...found, allowed: mayHaveOne(found.person) };
};

const USED_EVERY = 5 * 60_000;
const lately = new Map<string, number>();
/** Notes that an agent is in use. Not at every call, and never in its way. */
export const noteUsed = (uid: string, now = Date.now()) => {
  if (now - (lately.get(uid) ?? 0) < USED_EVERY) return;
  lately.set(uid, now);
  db.update(AgentTable)
    // Without this it would count as a change to the agent.
    .set({ lastUsedAt: new Date(now), updated_at: AgentTable.updated_at as any })
    .where(eq(AgentTable.uid, uid))
    .catch((e: any) => console.error("Last use not saved:", e.message));
};
