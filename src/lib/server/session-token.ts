import jwt from "jsonwebtoken";
import { UserRoles, type Session, type UserModel } from "../types/models/user";

export const SESSION_SECONDS = 60 * 60;

/**
 * Holds the moment a person's sessions were last ended, in milliseconds. The
 * API service reads the same key, so keep the name and the value as they are.
 */
export const validAfterKey = (uid: string) => `session-valid-after:${uid}`;

const sessionSecret = () =>
  process.env.JWT_CLIENT_SECRET || "your-session-secret";

/**
 * `issued` is when the person's details were read, not when we got here.
 * `code` is whether they also proved that they can read their email.
 */
export const signSession = (user: UserModel, issued: number, code: boolean) =>
  jwt.sign({ uid: user.uid, user, issued, code }, sessionSecret(), {
    expiresIn: SESSION_SECONDS,
    algorithm: "HS256",
  });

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
  const validAfter = Number((await read(validAfterKey(uid))) ?? 0);
  if ((session.issued ?? session.iat * 1000) < validAfter) {
    throw new Error("This session was ended");
  }
  return session;
};
