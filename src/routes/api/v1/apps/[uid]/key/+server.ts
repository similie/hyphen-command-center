import { readBody } from "$lib/server";
import { appOwner, renewKey } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

/** Gives an app another key. The answer has it, once. */
export const POST: RequestHandler = async (event) => {
  const body = await readBody(event);
  await appOwner(event);
  return json(await renewKey(event.params.uid, body), {
    headers: { "cache-control": "no-store" },
  });
};
