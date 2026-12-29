import { UserQuery } from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

/** For the phone app, which can't read its own session. */
export const GET: RequestHandler = async (event) => {
  const user = await UserQuery.sessionUser(event);
  if (!user) {
    throw error(401, "Unauthorized");
  }
  const { uid, name, role } = user;
  return json({ uid, name, role });
};
