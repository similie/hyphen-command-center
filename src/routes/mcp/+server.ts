import { apiUrl, callApi } from "$lib/server";
import { issuerOf, WHERE_TO_LOOK } from "$lib/server/oauth";
import { agentBehind, noteUsed } from "$lib/server/db/query";
import { signCall } from "$lib/server/session-token";
import { json, type RequestHandler } from "@sveltejs/kit";

/**
 * Where agents such as Claude come in, by the Model Context Protocol. This
 * looks at the key, and the API answers the question.
 */
export const POST: RequestHandler = async (event) => {
  const { request, locals } = event;
  const said = request.headers.get("authorization") ?? "";
  const [, key] = /^Bearer +(\S+) *$/i.exec(said) ?? [];
  const agent = await agentBehind(key);
  if (!agent) {
    // Programs that can sign in read here where that is.
    const issuer = issuerOf(event, await locals.config());
    const about = [
      issuer && `resource_metadata="${issuer}${WHERE_TO_LOOK}"`,
      key && 'error="invalid_token"',
    ].filter(Boolean);
    return json(
      {
        message: key
          ? "This key doesn't work, or not any more. Make a new one in Command Center, under Agents."
          : "Sign in, or send the key of the agent as: Authorization: Bearer <key>. Command Center makes one, under Agents.",
      },
      {
        status: 401,
        headers: {
          "www-authenticate": `Bearer ${about.join(", ") || 'realm="Hyphen"'}`,
        },
      },
    );
  }
  if (!agent.allowed) {
    return json(
      { message: "The person who connected this agent is no longer a manager" },
      { status: 403 },
    );
  }
  noteUsed(agent.uid);
  const { uid: id, name, may, sites, person } = agent;
  return callApi(request, {
    base: apiUrl(await locals.config()),
    path: "mcp",
    session: signCall(person as Parameters<typeof signCall>[0], {
      id,
      name,
      may,
      sites,
    }),
  });
};
