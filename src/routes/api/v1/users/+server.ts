import { VerificationContext } from "$lib";
import { siteUrl } from "$lib/server";
import { UserQuery } from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

/** The id in a filter that names one person and nothing else. */
const onlyUid = (where: unknown) => {
  const { uid, ...others } = (where ?? {}) as Record<string, unknown>;
  return Object.keys(others).length ? undefined : uid;
};

export const GET: RequestHandler = async (event) => {
  try {
    const sessionUser = await UserQuery.isAdmin(event);
    if (!sessionUser) {
      throw error(401, "Unauthorized");
    }
    const url = new URL(event.request.url);
    const skip = url.searchParams.get("skip") || 0;
    const limit = url.searchParams.get("limit") || 0;
    const active = url.searchParams.get("active") || true;
    const query = new UserQuery(sessionUser);
    const users = await query.all(+skip, +limit, Boolean(active));
    return json(users);
  } catch (e: any) {
    console.error("Conversation Error", e);
    throw error(500, e.message);
  }
};

export const PUT: RequestHandler = async (event) => {
  const sessionUser = await UserQuery.sessionUser(event);
  if (!sessionUser) {
    throw error(401, "Unauthorized");
  }
  const body = await event.request.json();
  const query = new UserQuery(sessionUser);
  const uid = onlyUid(body?.where);
  const user = await query.changePerson(sessionUser, uid, body?.values);
  // if we are updating the profile, we should
  // save the cookie
  if (user.uid === sessionUser.uid) {
    await query.renewSession(event, user.uid);
  }
  return json([user]);
};

export const DELETE: RequestHandler = async (event) => {
  const sessionUser = await UserQuery.isAdmin(event);
  if (!sessionUser) {
    throw error(401, "Unauthorized");
  }
  const query = new UserQuery(sessionUser);
  const uid = onlyUid(await event.request.json());
  return json([await query.removePerson(sessionUser, uid)]);
};

export const POST: RequestHandler = async (event) => {
  const sessionUser = await UserQuery.isAdmin(event);
  const config = await event.locals.config();
  if (!sessionUser || !config) {
    throw error(401, "Unauthorized");
  }
  const query = new UserQuery(sessionUser);
  const body = await event.request.json();
  const user = await query.createPerson(sessionUser, body, config);
  const { sent, link } = await query.sendPasswordLink(
    user,
    config,
    siteUrl(event, config),
    VerificationContext.INVITATION,
  );
  return json({
    ...user,
    invited: sent,
    ...UserQuery.linkFor(sessionUser, sent, link),
  });
};
