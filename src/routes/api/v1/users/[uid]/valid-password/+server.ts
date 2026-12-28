import { UserQuery } from "$lib/server/db/query";
import { error, type RequestHandler, json } from "@sveltejs/kit";

/** Checks your own password before you change it. */
export const POST: RequestHandler = async (event) => {
  const session = await event.locals.auth();
  if (!session) {
    throw error(401, "Unauthorized");
  }
  const { uid } = session.user;
  if (uid !== event.params.uid) {
    throw error(403, "You can only check your own password");
  }
  const { password } = await event.request.json();
  const valid = await new UserQuery(session.user).validPassword(password, uid);
  return json({ valid });
};
