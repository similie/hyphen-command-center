import { readBody } from "$lib/server";
import { appOwner, pauseApp } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

export const PUT: RequestHandler = async (event) => {
  const body = await readBody(event);
  await appOwner(event);
  return json(await pauseApp(event.params.uid, body));
};
