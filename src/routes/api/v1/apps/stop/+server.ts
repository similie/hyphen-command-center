import { keepAppsBack } from "$lib/server/app-orders";
import { appOwner, listApps, pauseAllApps } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

/** All of them at once. An admin lets each in again. */
export const POST: RequestHandler = async (event) => {
  await appOwner(event);
  await keepAppsBack(event, await pauseAllApps());
  return json(await listApps());
};
