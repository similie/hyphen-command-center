import { readBody } from "$lib/server";
import { keepBack } from "$lib/server/agent-orders";
import { agentOwner, letIn, readAsk, UserQuery } from "$lib/server/db/query";
import { backTo, issuerOf } from "$lib/server/oauth";
import { error, json, type RequestHandler } from "@sveltejs/kit";

/** Somebody said yes to a program. The answer is where to go back to. */
export const POST: RequestHandler = async (event) => {
  const body = await readBody(event);
  const person = await agentOwner(event);
  const config = await event.locals.config();
  const issuer = issuerOf(event, config);
  if (!issuer) throw error(409, "An admin has to fill in the address of this Hyphen, under Settings");
  // What the page showed came from the same words, and is looked at again.
  const ask = await readAsk(new URLSearchParams(String(body?.ask ?? "")), issuer);
  if ("problem" in ask) throw error(400, ask.problem);
  const { code, less } = await letIn(person, ask, body?.settings);
  if (less) await keepBack(config, UserQuery.getSession(event), [less]);
  return json(
    { to: backTo(ask.address, { code, state: ask.state, iss: issuer }) },
    { headers: { "cache-control": "no-store" } },
  );
};
