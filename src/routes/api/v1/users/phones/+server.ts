import { readBody } from "$lib/server";
import { addPhone, listPhones } from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

/** Your phones that stay signed in. */
export const GET: RequestHandler = async (event) => {
  const session = await event.locals.auth();
  if (!session) {
    throw error(401, "Unauthorized");
  }
  return json(await listPhones(session.uid));
};

/** The app asks for this right after somebody signed in on it. */
export const POST: RequestHandler = async (event) => {
  // Every browser says this about a page, and no page can leave it out.
  if (event.request.headers.has("sec-fetch-site")) {
    throw error(403, "Forbidden");
  }
  const { name } = (await readBody(event)) ?? {};
  const session = await event.locals.auth();
  if (!session) {
    throw error(401, "Unauthorized");
  }
  return json({ key: await addPhone(session, name) });
};
