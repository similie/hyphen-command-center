import { UserQuery } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

// Not a GET, or an image on a page could sign people out.
export const POST: RequestHandler = async (event) => {
  await UserQuery.forgetBrowser(event);
  await UserQuery.logout(event);
  return json({ success: true });
};
