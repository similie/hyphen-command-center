import { UserQuery } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";
export const GET: RequestHandler = async (event) => {
  // Not event.locals.auth(), because looking shouldn't renew the session.
  const session = await UserQuery.readSession(event);
  if (!session) {
    return json({ ok: false });
  }
  /**
   * If we have no activity before the session expires then return false
   * so the user can be redirected to the login page
   */
  if (new UserQuery().isTokenExpiring(session, 30)) {
    UserQuery.forgetSession(event);
    return json({ ok: false });
  }
  return json({ ok: true });
};
