import { passToApi } from "$lib/server";
import { json, type RequestHandler } from "@sveltejs/kit";

// The API's own addresses end with a slash or not, so leave them alone.
export const trailingSlash = "ignore";

/** Pages can't read the session, so their calls to the API pass through here. */
const handler: RequestHandler = async (event) =>
  (await event.locals.auth())
    ? passToApi(event)
    : json({ message: "Unauthorized" }, { status: 401 });

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
