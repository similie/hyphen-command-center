import jwt from "jsonwebtoken";
import type { UserModel } from "../types/models/user";

export type SessionToken = jwt.JwtPayload & { user: UserModel };

const sessionSecret = () =>
  process.env.JWT_CLIENT_SECRET || "your-session-secret";

export const signSession = (user: UserModel) =>
  jwt.sign({ uid: user.uid, user }, sessionSecret(), {
    expiresIn: "1h",
    algorithm: "HS256",
  });

/** Throws when the token isn't ours or has run out. */
export const readSession = (token: string) =>
  jwt.verify(token, sessionSecret(), {
    algorithms: ["HS256"],
  }) as SessionToken;
