import { issuerOf, metadata } from "$lib/server/oauth";
import { json, type RequestHandler } from "@sveltejs/kit";

/** Programs look here for how an agent signs in, before they ask a person. */
export const GET: RequestHandler = async (event) => {
  const issuer = issuerOf(event, await event.locals.config());
  const path = event.params.path ?? "";
  const known = issuer ? metadata(issuer) : {};
  // Our pages would only confuse them, so anything else is a short no.
  if (!Object.hasOwn(known, path)) return json({ message: "Not Found" }, { status: 404 });
  return json(known[path], { headers: { "cache-control": "no-cache" } });
};
