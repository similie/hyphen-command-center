import { readBody } from "$lib/server";
import { keepBack } from "$lib/server/agent-orders";
import {
  agentOwner,
  changeAgent,
  endAgent,
  UserQuery,
} from "$lib/server/db/query";
import { json, type RequestEvent, type RequestHandler } from "@sveltejs/kit";

const cancel = async (event: RequestEvent, uid: string) =>
  keepBack(await event.locals.config(), UserQuery.getSession(event), [uid]);

export const PUT: RequestHandler = async (event) => {
  const body = await readBody(event);
  const { agent, less } = await changeAgent(
    await agentOwner(event),
    event.params.uid,
    body,
  );
  if (less) await cancel(event, agent.uid);
  return json(agent);
};

export const DELETE: RequestHandler = async (event) => {
  const ended = await endAgent(await agentOwner(event), event.params.uid);
  await cancel(event, ended.uid);
  return json(ended);
};
