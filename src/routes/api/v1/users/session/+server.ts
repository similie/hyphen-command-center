import { json, type RequestHandler } from "@sveltejs/kit";
/** Browsers call this while someone works, which renews their session. */
export const GET: RequestHandler = async (event) => {
  const session = await event.locals.auth();
  return json({ ok: !!session });
};
