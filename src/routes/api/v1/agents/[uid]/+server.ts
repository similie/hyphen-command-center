import { agentOwner, endAgent } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

export const DELETE: RequestHandler = async (event) =>
  json(await endAgent(await agentOwner(event), event.params.uid));
