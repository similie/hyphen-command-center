import { KEY_LASTS, LONGEST_NAME, MOST_SITES } from "$lib/agents";
import { APP_RIGHTS, MOST_APPS } from "$lib/apps";
import { hashOf } from "$lib/server/utils/security";
import {
  UserRoles,
  type AppRight,
  type AppSettings,
  type AppWithKey,
  type ListedApp,
  type UserModel,
  type UUID,
} from "$lib/types";
import { error, type RequestEvent } from "@sveltejs/kit";
import { desc, eq, sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { validate } from "uuid";
import { AppTable, UserTable } from "../schema";
import { personHere } from "./agent";
import { db } from "./db.server";
import { noteUsedIn } from "./last-used";

const DAY = 24 * 60 * 60_000;
/** Such a key is easy to recognise when somebody publishes one by accident. */
const START = "hyphen_app_";
const KEY = new RegExp(`^${START}[\\w-]{43}$`);

/** The person of this request, if they may give programs a key. */
export const appOwner = async (event: RequestEvent) => {
  const person = await personHere(event);
  if (person?.role !== UserRoles.ADMIN) throw error(401, "Unauthorized");
  return person;
};

/** Everything but the hash of the key. */
const COLUMNS = {
  uid: AppTable.uid,
  name: AppTable.name,
  may: AppTable.may,
  sites: AppTable.sites,
  madeBy: { uid: UserTable.uid, name: UserTable.name },
  ending: AppTable.ending,
  paused: AppTable.paused,
  expiresAt: AppTable.expiresAt,
  lastUsedAt: AppTable.lastUsedAt,
  createdAt: AppTable.created_at,
};
const find = (uid?: string) =>
  db
    .select(COLUMNS)
    .from(AppTable)
    .leftJoin(UserTable, eq(UserTable.uid, AppTable.madeBy))
    .where(uid ? eq(AppTable.uid, uid) : undefined)
    .orderBy(desc(AppTable.created_at), AppTable.uid) as unknown as Promise<ListedApp[]>;
export const listApps = () => find();

const gone = (): never => {
  throw error(404, "This app was ended already");
};
const idIn = (uid: unknown) =>
  typeof uid === "string" && validate(uid) ? uid : gone();
const listed = async (uid: string) => (await find(uid))[0] ?? gone();

const settingsIn = (body: unknown): AppSettings => {
  const { name, may, sites } = (body ?? {}) as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim() || name.trim().length > LONGEST_NAME) {
    throw error(400, "Fill in a name");
  }
  if (!APP_RIGHTS.some(({ value }) => value === may)) {
    throw error(400, "Choose what it may do");
  }
  const some = Array.isArray(sites) && sites.length > 0 && sites.length <= MOST_SITES;
  if (sites !== null && !(some && sites.every((id) => typeof id === "string" && validate(id)))) {
    throw error(400, "Choose the whole fleet or at least one site");
  }
  return {
    name: name.trim(),
    may: may as AppRight,
    sites: sites && ([...new Set(sites as UUID[])] as UUID[]),
  };
};

/** A new key and what is kept of it. This is the only time that anybody sees it. */
const newKey = (body: unknown) => {
  const { days } = (body ?? {}) as Record<string, unknown>;
  if (!KEY_LASTS.some((one) => one.days === days)) {
    throw error(400, "Choose how long the key works");
  }
  const key = START + randomBytes(32).toString("base64url");
  const kept = {
    keyHash: hashOf(key),
    ending: key.slice(-4),
    expiresAt: days ? new Date(Date.now() + (days as number) * DAY) : null,
  };
  return { key, kept };
};

export const makeApp = async (person: UserModel, body: unknown): Promise<AppWithKey> => {
  const settings = settingsIn(body);
  const { key, kept } = newKey(body);
  if ((await db.$count(AppTable)) >= MOST_APPS) {
    throw error(409, "There are many apps already. End one that nobody uses any more");
  }
  const [{ uid }] = await db
    .insert(AppTable)
    .values({ ...settings, ...kept, madeBy: person.uid })
    .returning({ uid: AppTable.uid });
  return { app: await listed(uid), key };
};

const change = async (asked: unknown, values: Partial<typeof AppTable.$inferInsert>) => {
  const uid = idIn(asked);
  await db.update(AppTable).set(values).where(eq(AppTable.uid, uid));
  return listed(uid);
};
/** `less` when it could do something before that it can't any more. */
export const changeApp = async (uid: unknown, body: unknown) => {
  const settings = settingsIn(body);
  const before = await listed(idIn(uid));
  const { may, sites } = settings;
  return {
    app: await change(uid, settings),
    less:
      (before.may === "run" && may === "read") ||
      (!!sites && (!before.sites || before.sites.some((id) => !sites.includes(id)))),
  };
};

/** Its old key stops at once. Everything else about the app stays. */
export const renewKey = async (uid: unknown, body: unknown): Promise<AppWithKey> => {
  const { key, kept } = newKey(body);
  return { app: await change(uid, kept), key };
};

export const pauseApp = async (uid: unknown, body: unknown) => {
  const { paused } = (body ?? {}) as Record<string, unknown>;
  if (typeof paused !== "boolean") throw error(400, '"paused" is true or false');
  return change(uid, { paused });
};
export const pauseAllApps = async () => {
  const paused = await db
    .update(AppTable)
    .set({ paused: true })
    .where(eq(AppTable.paused, false))
    .returning({ uid: AppTable.uid });
  return paused.map(({ uid }) => uid);
};

/** Its key stops working at once. */
export const endApp = async (uid: unknown) => {
  const [ended] = await db
    .delete(AppTable)
    .where(eq(AppTable.uid, idIn(uid)))
    .returning({ uid: AppTable.uid });
  return ended ?? gone();
};

/** The app of a key, also when it can't come in now. */
export const appBehind = async (key: string | undefined) => {
  if (!key || !KEY.test(key)) return undefined;
  const [found] = await db
    .select({
      id: AppTable.uid,
      name: AppTable.name,
      may: AppTable.may,
      sites: AppTable.sites,
      paused: AppTable.paused,
      ended: sql<boolean>`coalesce(${AppTable.expiresAt} <= now(), false)`,
    })
    .from(AppTable)
    .where(eq(AppTable.keyHash, hashOf(key)));
  return found;
};

export const noteAppUsed = noteUsedIn(AppTable);
