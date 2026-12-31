import { readBody } from "$lib/server";
import { keepAppsBack } from "$lib/server/app-orders";
import { appOwner, changeApp, endApp } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

export const PUT: RequestHandler = async (event) => {
  const body = await readBody(event);
  await appOwner(event);
  const { app, less } = await changeApp(event.params.uid, body);
  if (less) await keepAppsBack(event, [app.uid]);
  return json(app);
};

export const DELETE: RequestHandler = async (event) => {
  await appOwner(event);
  const ended = await endApp(event.params.uid);
  await keepAppsBack(event, [ended.uid]);
  return json(ended);
};
