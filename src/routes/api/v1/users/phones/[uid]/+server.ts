import { endPhone } from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

/** Ends one of your phones, such as one that you lost. */
export const DELETE: RequestHandler = async (event) => {
  const session = await event.locals.auth();
  if (!session) {
    throw error(401, "Unauthorized");
  }
  return json(await endPhone(event, session, event.params.uid));
};
