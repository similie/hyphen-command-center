import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { sessionSecret } from "./settings";
import type { AgentRight } from "../types/models/agent";
import type { AppRight } from "../types/models/app";
import { UserRoles, type Session, type UserModel } from "../types/models/user";

export const SESSION_SECONDS = 60 * 60;

/**
 * Holds the moment a person's sessions were last ended, in milliseconds. The
 * API service reads the same key, so keep the name and the value as they are.
 */
export const validAfterKey = (uid: string) => `session-valid-after:${uid}`;

/**
 * `issued` is when the person's details were read, not when we got here.
 * `code` is whether they also proved that they can read their email.
 */
export const signSession = (user: UserModel, issued: number, code: boolean) =>
  jwt.sign({ uid: user.uid, user, issued, code }, sessionSecret(), {
    expiresIn: SESSION_SECONDS,
    algorithm: "HS256",
  });

const CALL_SECONDS = 60;

/**
 * For one call of an agent. The API opens nothing else with it, and it is no
 * session here. It says who the person is, and not how to reach them.
 */
export const signCall = (
  { uid, name, role }: Pick<UserModel, "uid" | "name" | "role">,
  agent: { id: string; name: string; may: AgentRight; sites: string[] | null },
) =>
  jwt.sign(
    { uid, user: { uid, name, role }, issued: Date.now(), code: true, agent },
    sessionSecret(),
    { expiresIn: CALL_SECONDS, algorithm: "HS256" },
  );

/** The same for one call of an app. There is no person in it, so it opens nothing of a person. */
export const signAppCall = (app: {
  id: string;
  name: string;
  may: AppRight;
  sites: string[] | null;
}) =>
  jwt.sign({ app }, sessionSecret(), {
    expiresIn: CALL_SECONDS,
    algorithm: "HS256",
  });

/** For one look at one public page. There is nobody in it, and it opens nothing else. */
export const signPageCall = (page: string) =>
  jwt.sign({ page }, sessionSecret(), {
    expiresIn: CALL_SECONDS,
    algorithm: "HS256",
  });

/** When this session was first issued, in milliseconds. */
export const issuedAt = ({ issued, iat }: Session) => issued ?? iat * 1000;

const KNOWN_SECONDS = 90 * 24 * 60 * 60;

/**
 * Marks a browser that someone signed in with. It opens nothing. It only
 * gives that browser its own number of tries.
 */
export const signKnownBrowser = (uid: string) => ({
  value: jwt.sign({ browser: randomUUID(), for: uid }, sessionSecret(), {
    expiresIn: KNOWN_SECONDS,
    algorithm: "HS256",
  }),
  maxAge: KNOWN_SECONDS,
});

/** The id of this browser, if this person signed in with it before. */
export const readKnownBrowser = (value: string | undefined, uid: string) => {
  try {
    const known = jwt.verify(value ?? "", sessionSecret(), {
      algorithms: ["HS256"],
    }) as { browser?: string; for?: string };
    return known.for === uid ? known.browser : undefined;
  } catch {
    return undefined;
  }
};

/** Whether this person's sessions were ended after this one was issued. */
export const wasEnded = async (
  session: Session,
  read: (key: string) => Promise<unknown>,
) => {
  const validAfter = Number((await read(validAfterKey(session.uid))) ?? 0);
  return issuedAt(session) < validAfter;
};

/**
 * Throws unless the token is ours, hasn't run out, belongs to someone who may
 * use the app, and was issued after their sessions were last ended.
 */
export const readSession = async (
  token: string,
  read: (key: string) => Promise<unknown>,
): Promise<Session> => {
  const session = jwt.verify(token, sessionSecret(), {
    algorithms: ["HS256"],
  }) as Session;
  const { uid, user, exp } = session;
  if (!uid || !exp || user?.uid !== uid || !(user.role >= UserRoles.USER)) {
    throw new Error("No access");
  }
  if ("agent" in session) {
    throw new Error("This is for one call of an agent");
  }
  if (await wasEnded(session, read)) {
    throw new Error("This session was ended");
  }
  return session;
};
