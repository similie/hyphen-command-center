import { UserRoles } from "$lib";
import { readBody } from "$lib/server";
import { UserQuery } from "$lib/server/db/query";
import { error, type RequestHandler, json } from "@sveltejs/kit";

export const PATCH: RequestHandler = async (event) => {
  const body = await readBody(event);
  const session = await event.locals.auth();
  if (!session) {
    throw error(401, "Unauthorized");
  }
  const { uid } = event.params;
  const own = session.user.uid === uid;
  if (!own && session.user.role < UserRoles.ADMIN) {
    throw error(401, "Unauthorized");
  }

  const query = new UserQuery(session.user);
  const user = await query.changePerson(session.user, uid, body);
  /**
   * We renew your own session so that it carries the new details
   */
  if (own) {
    await query.renewSession(event, session);
  }
  return json(user);
};
