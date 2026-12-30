import { readBody } from "$lib/server";
import { leavePhone, UserQuery } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

// Not a GET, or an image on a page could sign people out.
export const POST: RequestHandler = async (event) => {
  // The app sends the key that it stays signed in with.
  const { phone } = (await readBody(event)) ?? {};
  await leavePhone(phone);
  await UserQuery.forgetBrowser(event);
  await UserQuery.logout(event);
  return json({ success: true });
};
