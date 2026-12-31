import { readBody } from "$lib/server";
import { appOwner, changeApp, endApp } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

export const PUT: RequestHandler = async (event) => {
  const body = await readBody(event);
  await appOwner(event);
  return json(await changeApp(event.params.uid, body));
};

export const DELETE: RequestHandler = async (event) => {
  await appOwner(event);
  return json(await endApp(event.params.uid));
};
