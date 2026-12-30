import { agentOwner, removeProgram, UserQuery } from "$lib/server/db/query";
import type { UUID } from "$lib/types";
import { json, type RequestHandler } from "@sveltejs/kit";

export const DELETE: RequestHandler = async (event) => {
  const { uid, agents } = await removeProgram(await agentOwner(event), event.params.uid);
  const config = await event.locals.config();
  // Other people may have let it in too. Each agent acts for its own person.
  for (const { uid: agent, person } of agents) {
    await new UserQuery().keepBackFor(config, person as UUID, [agent]);
  }
  return json({ uid });
};
