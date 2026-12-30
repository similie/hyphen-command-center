import { readBody } from "$lib/server";
import { agentOwner, connectAgent, listAgents } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

export const GET: RequestHandler = async (event) =>
  json(await listAgents(await agentOwner(event)));

/** Connects one. The answer has its key, once. */
export const POST: RequestHandler = async (event) => {
  const body = await readBody(event);
  return json(await connectAgent(await agentOwner(event), body), {
    headers: { "cache-control": "no-store" },
  });
};
