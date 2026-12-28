import { UserQuery } from "$lib/server/db/query";
import { json } from "@sveltejs/kit";
import { error, type RequestHandler } from "@sveltejs/kit";

/** Tells the sign-up page whether an email address is still free. */
export const POST: RequestHandler = async (event) => {
  const config = await event.locals.config();
  if (!config?.publicSite) {
    throw error(403, "Forbidden");
  }
  const body = await event.request.json().catch(() => null);
  const { email, ...others } = body ?? {};
  if (typeof email !== "string" || !email || Object.keys(others).length) {
    throw error(400, "Invalid Request");
  }

  try {
    const query = new UserQuery();
    const results = await query.find({ email });
    return json({ valid: !results.length });
  } catch (e: any) {
    console.error("Search Error", e);
    throw error(500, e.message);
  }
};
