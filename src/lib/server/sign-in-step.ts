import type { UUID } from "$lib";
import type { RequestEvent } from "@sveltejs/kit";
import { randomBytes } from "node:crypto";
import { RedisCache } from "$lib/server/cache/redis";
import { secureCookies } from "$lib/server/settings";

/**
 * Remembers, between the password and the emailed code, who is signing in. It
 * isn't a session: only the code step looks it up, and nothing else knows it.
 */
const COOKIE = "s-sign-in-step";
const SECONDS = 15 * 60;
const keyFor = (id: string) => `sign-in-step:${id}`;

/** `issued` is when the password was checked. */
export type SignInStep = { uid: UUID; issued: number };

export const startSignInStep = async (
  event: RequestEvent,
  step: SignInStep,
) => {
  const id = randomBytes(32).toString("base64url");
  await RedisCache.set(keyFor(id), step, SECONDS);
  event.cookies.set(COOKIE, id, {
    path: "/",
    httpOnly: true,
    secure: secureCookies(),
    sameSite: "strict",
    maxAge: SECONDS,
  });
};

export const readSignInStep = async (event: RequestEvent) => {
  const id = event.cookies.get(COOKIE);
  return id ? RedisCache.get<SignInStep>(keyFor(id)) : null;
};

export const endSignInStep = async (event: RequestEvent) => {
  const id = event.cookies.get(COOKIE);
  if (id) {
    await RedisCache.del(keyFor(id));
    event.cookies.delete(COOKIE, { path: "/", secure: secureCookies() });
  }
};
