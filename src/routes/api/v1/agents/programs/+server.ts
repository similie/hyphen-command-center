import { readBody } from "$lib/server";
import { agentOwner, listPrograms, makeProgram } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

export const GET: RequestHandler = async (event) =>
  json(await listPrograms(await agentOwner(event)));

/** Makes a client ID. The answer has its secret, once. */
export const POST: RequestHandler = async (event) => {
  const body = await readBody(event);
  return json(await makeProgram(await agentOwner(event), body), {
    headers: { "cache-control": "no-store" },
  });
};
