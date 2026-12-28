import { apiUrl, callApi } from "$lib/server";
import { UserQuery } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

// The API's own addresses end with a slash or not, so leave them alone.
export const trailingSlash = "ignore";

const PREFIX = "/api/v2/";

/** Pages can't read the session, so their calls to the API pass through here. */
const handler: RequestHandler = async (event) => {
  if (!(await event.locals.auth())) {
    return json({ message: "Unauthorized" }, { status: 401 });
  }
  const { pathname, search } = event.url;
  return callApi(event.request, {
    base: apiUrl(await event.locals.config()),
    path: pathname.slice(PREFIX.length) + search,
    session: UserQuery.getSession(event),
  });
};

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
