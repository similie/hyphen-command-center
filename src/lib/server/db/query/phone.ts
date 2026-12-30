import { hashOf } from "$lib/server/utils/security";
import { issuedAt, wasEnded } from "$lib/server/session-token";
import { CacheAway, RedisCache } from "$lib/server/cache";
import type { Session, SignedInPhone, UUID } from "$lib/types";
import { error, type RequestEvent } from "@sveltejs/kit";
import { and, desc, eq, gt, inArray, lte } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { validate } from "uuid";
import { PhoneTable } from "../schema";
import { db } from "./db.server";
import { UserQuery } from "./user";

/**
 * Phones stay signed in for a month after their last contact. The app has a
 * key for that and gets an ordinary session with it, which lasts an hour.
 * Every key works once and brings the next one.
 */
const LASTS = 30 * 24 * 60 * 60_000;
/** A key is only for somebody who just typed their password, and maybe a code. */
const JUST_NOW = 20 * 60_000;
const MOST_PHONES = 10;
const MOST_GIVEN = 8;
const LONGEST_NAME = 80;

/** Such a key is easy to recognise when somebody publishes one by accident. */
const KEY = /^hyphen_p_([\w-]{22})[\w-]{43}$/;
const secret = (bytes: number) => randomBytes(bytes).toString("base64url");
const nextKey = (start: string) => `hyphen_p_${start}${secret(32)}`;
const startOf = (key: unknown) =>
  typeof key === "string" ? KEY.exec(key)?.[1] : undefined;

const tooOld = () => lte(PhoneTable.lastUsedAt, new Date(Date.now() - LASTS));
const readCache = (key: string) => RedisCache.get(key);

/** The key is only ever told to this phone. */
export const addPhone = async (session: Session, name: unknown) => {
  if (Date.now() - issuedAt(session) > JUST_NOW) {
    throw error(403, "Sign in again");
  }
  if (typeof name !== "string" || !name.trim()) {
    throw error(400, "Fill in a name");
  }
  await db.delete(PhoneTable).where(tooOld());
  const start = secret(16);
  const key = nextKey(start);
  const [{ uid }] = await db
    .insert(PhoneTable)
    .values({
      person: session.uid,
      name: name.trim().slice(0, LONGEST_NAME),
      startHash: hashOf(start),
      givenHashes: [hashOf(key)],
      code: !!session.code,
    })
    .returning({ uid: PhoneTable.uid });
  // Somebody may have blocked them in this very moment.
  if (await wasEnded(session, readCache)) {
    await db.delete(PhoneTable).where(eq(PhoneTable.uid, uid));
    throw error(401, "Unauthorized");
  }
  const unused = db
    .select({ uid: PhoneTable.uid })
    .from(PhoneTable)
    .where(eq(PhoneTable.person, session.uid))
    .orderBy(desc(PhoneTable.lastUsedAt))
    .offset(MOST_PHONES);
  await db.delete(PhoneTable).where(inArray(PhoneTable.uid, unused));
  return key;
};

/** Takes a key that still counts and gives the next one. */
const turn = (key: string, start: string) =>
  db.transaction(async (tx) => {
    const [phone] = await tx
      .select()
      .from(PhoneTable)
      .where(eq(PhoneTable.startHash, hashOf(start)))
      .for("update");
    if (!phone) return undefined;
    const this_ = eq(PhoneTable.uid, phone.uid);
    const hash = hashOf(key);
    const again = phone.usedHash === hash;
    const copied = !again && !phone.givenHashes.includes(hash);
    const now = new Date();
    if (copied || now.getTime() - phone.lastUsedAt.getTime() > LASTS) {
      await tx.delete(PhoneTable).where(this_);
      return { ...phone, copied, next: undefined };
    }
    const next = nextKey(start);
    // When it comes with the same key again, an answer got lost on the way. It
    // can still arrive, so what was in it works too, until the first is used.
    const given = [...(again ? phone.givenHashes : []), hashOf(next)];
    await tx
      .update(PhoneTable)
      .set({
        usedHash: hash,
        givenHashes: given.slice(-MOST_GIVEN),
        lastUsedAt: now,
      })
      .where(this_);
    return { ...phone, copied, next };
  });

/** Signs a phone in again, and gives it the key for the next time. */
export const renewPhone = async (event: RequestEvent, key: unknown) => {
  // From before the look at the table, so that ending this phone ends it too.
  const issued = Date.now();
  const start = startOf(key);
  const phone = start && (await turn(key as string, start));
  if (!phone) {
    throw error(401, "Sign in again");
  }
  const { uid, person, copied, next, code } = phone;
  if (copied) {
    // Two have the keys of this phone, and nobody knows which one is right.
    await UserQuery.endSessions(person as UUID);
    console.warn(`The phone ${uid} came with an old key, so it has to sign in again`);
  }
  const config = await event.locals.config();
  const enough = code || !config?.twoFactorAuth;
  try {
    const session =
      next &&
      enough &&
      (await new UserQuery().renewSession(
        event,
        { uid: person, code } as Session,
        issued,
      ));
    if (session) return next;
  } catch (e) {
    // The key it came with still works, so it can try again in a moment.
    if (e instanceof CacheAway) {
      throw error(503, "Hyphen is not ready. Try again in a moment.");
    }
    throw e;
  }
  await db.delete(PhoneTable).where(eq(PhoneTable.uid, uid));
  throw error(401, "Sign in again");
};

/** Somebody signs out on their phone. It has the key, so nothing else is needed. */
export const leavePhone = async (key: unknown) => {
  const start = startOf(key);
  if (!start) return;
  await db.delete(PhoneTable).where(eq(PhoneTable.startHash, hashOf(start)));
};

export const listPhones = async (person: UUID) =>
  (await db
    .select({
      uid: PhoneTable.uid,
      name: PhoneTable.name,
      lastUsedAt: PhoneTable.lastUsedAt,
      createdAt: PhoneTable.created_at,
    })
    .from(PhoneTable)
    .where(
      and(
        eq(PhoneTable.person, person),
        gt(PhoneTable.lastUsedAt, new Date(Date.now() - LASTS)),
      ),
    )
    .orderBy(desc(PhoneTable.lastUsedAt), PhoneTable.uid)) as unknown as SignedInPhone[];

/**
 * Ends one of somebody's own phones. The session on it can still have an hour,
 * so this ends all of theirs. This browser gets a new one, and their other
 * phones get one by themselves.
 */
export const endPhone = async (
  event: RequestEvent,
  session: Session,
  uid: unknown,
) => {
  const [ended] =
    typeof uid === "string" && validate(uid)
      ? await db
          .delete(PhoneTable)
          .where(and(eq(PhoneTable.uid, uid), eq(PhoneTable.person, session.uid)))
          .returning({ uid: PhoneTable.uid })
      : [];
  if (!ended) throw error(404, "This phone was ended already");
  await UserQuery.endSessions(session.uid);
  await new UserQuery().renewSession(event, session, Date.now());
  return ended;
};
