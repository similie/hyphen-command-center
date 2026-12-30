import { readBody, siteUrl } from "$lib/server";
import { keepBack } from "$lib/server/agent-orders";
import {
  agentsOf,
  InvitationQuery,
  mayHaveOne,
  UserQuery,
} from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

/** The id in a filter that names one person and nothing else. */
const onlyUid = (where: unknown) => {
  const { uid, ...others } = (where ?? {}) as Record<string, unknown>;
  return Object.keys(others).length ? undefined : uid;
};

export const PUT: RequestHandler = async (event) => {
  const body = await readBody(event);
  const session = await event.locals.auth();
  if (!session) {
    throw error(401, "Unauthorized");
  }
  const sessionUser = session.user;
  const query = new UserQuery();
  const uid = onlyUid(body?.where);
  const config = await event.locals.config();
  const user = await query.changePerson(sessionUser, uid, body?.values, {
    config,
    url: config ? siteUrl(event, config) : "",
  });
  // if we are updating the profile, we should
  // save the cookie
  if (user.uid === sessionUser.uid) {
    await query.renewSession(event, session);
  }
  if (!mayHaveOne(user)) {
    const agents = await agentsOf(user.uid);
    await keepBack(config, UserQuery.getSession(event), agents);
  }
  return json([user]);
};

export const DELETE: RequestHandler = async (event) => {
  const uid = onlyUid(await readBody(event));
  const sessionUser = await UserQuery.isAdmin(event);
  if (!sessionUser) {
    throw error(401, "Unauthorized");
  }
  const query = new UserQuery();
  const agents = await agentsOf(uid);
  const removed = await query.removePerson(sessionUser, uid);
  await keepBack(
    await event.locals.config(),
    UserQuery.getSession(event),
    agents,
  );
  return json([removed]);
};

/** Invites someone. They get a link by email, and choose the rest themselves. */
export const POST: RequestHandler = async (event) => {
  const body = await readBody(event);
  const sessionUser = await UserQuery.isAdmin(event);
  const config = await event.locals.config();
  if (!sessionUser || !config) {
    throw error(401, "Unauthorized");
  }
  const url = siteUrl(event, config);
  return json(
    await new InvitationQuery().invite(sessionUser, body, config, url),
  );
};
