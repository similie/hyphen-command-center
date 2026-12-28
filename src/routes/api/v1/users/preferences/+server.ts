import { readPreferences } from "$lib/preferences";
import { readBody } from "$lib/server";
import { ConfigQuery, UserQuery } from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

/** Changes how you see things. What isn't in the request stays as it is. */
export const PATCH: RequestHandler = async (event) => {
  const chosen = readPreferences(await readBody(event));
  const user = await UserQuery.sessionUser(event);
  if (!user) {
    throw error(401, "Unauthorized");
  }
  if (!chosen) {
    throw error(400, "Invalid Request");
  }
  return json(await new ConfigQuery().savePreferences(user.uid, chosen));
};
