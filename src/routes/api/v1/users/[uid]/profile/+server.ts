import { UserRoles } from "$lib";
import { UserQuery } from "$lib/server/db/query";
import { error, type RequestHandler, json } from "@sveltejs/kit";

export const PATCH: RequestHandler = async (event) => {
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
  const body = await event.request.json();
  const user = await query.changePerson(session.user, uid, body);
  /**
   * We renew your own session so that it carries the new details
   */
  if (own) {
    await query.renewSession(event, user.uid);
  }
  return json(user);
};
