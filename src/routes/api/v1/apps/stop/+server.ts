import { appOwner, pauseAllApps } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

/** All of them at once. An admin lets each in again. */
export const POST: RequestHandler = async (event) => {
  await appOwner(event);
  return json(await pauseAllApps());
};
