import { readBody } from "$lib/server";
import { keepAppsBack } from "$lib/server/app-orders";
import { appOwner, pauseApp } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

export const PUT: RequestHandler = async (event) => {
  const body = await readBody(event);
  await appOwner(event);
  const app = await pauseApp(event.params.uid, body);
  if (app.paused) await keepAppsBack(event, [app.uid]);
  return json(app);
};
