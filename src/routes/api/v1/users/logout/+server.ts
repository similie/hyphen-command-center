import { UserQuery } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";
export const GET: RequestHandler = async (event) => {
  await UserQuery.forgetBrowser(event);
  UserQuery.logout(event);
  return json({ success: true });
};
