import { readBody } from "$lib/server";
import { appOwner, listApps, makeApp } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

export const GET: RequestHandler = async (event) => {
  await appOwner(event);
  return json(await listApps());
};

/** Makes one. The answer has its key, once. */
export const POST: RequestHandler = async (event) => {
  const body = await readBody(event);
  return json(await makeApp(await appOwner(event), body), {
    headers: { "cache-control": "no-store" },
  });
};
