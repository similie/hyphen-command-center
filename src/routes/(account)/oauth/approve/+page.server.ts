import { readApi } from "$lib/server";
import { agentFrom, personHere, readAsk } from "$lib/server/db/query";
import { backTo, issuerOf, isThisComputer } from "$lib/server/oauth";
import { APPLICATION_ROUTING, UserRoles, type AgentRules, type ISite } from "$lib";
import { redirect, type ServerLoadEvent } from "@sveltejs/kit";

/** What a program wants, for the person who has to say yes. Nobody is sent on without a click. */
export const load = async (event: ServerLoadEvent) => {
  const { config } = await event.parent();
  const person = await personHere(event);
  if (!person) {
    const next = encodeURIComponent(event.url.pathname + event.url.search);
    throw redirect(303, `${APPLICATION_ROUTING().USERS.signin}?next=${next}`);
  }
  event.setHeaders({
    "cache-control": "no-store",
    // Another site can't show this page inside its own, to have it clicked.
    "content-security-policy": "frame-ancestors 'none'",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
  });
  const issuer = issuerOf(event, config);
  if (!issuer) {
    return {
      wrong: "An admin has to fill in the address of this Hyphen first, under Settings.",
    };
  }
  const ask = await readAsk(event.url.searchParams, issuer);
  const back = (code: string) =>
    ask.address
      ? backTo(ask.address, { error: code, state: ask.state ?? null, iss: issuer })
      : undefined;
  if ("problem" in ask) {
    return { wrong: ask.problem, back: ask.code && back(ask.code) };
  }
  const { program, address } = ask;
  const about = {
    program: program.name,
    host: new URL(address).host,
    here: isThisComputer(address),
    back: back("access_denied"),
  };
  if (person.role < UserRoles.MANAGER) return { ...about, notYou: true };
  const [before, sites, rules] = await Promise.all([
    agentFrom(person, program.uid),
    readApi(event, `sites/?sort=${encodeURIComponent('{"name":"ASC"}')}`),
    readApi(event, "agents/rules"),
  ]);
  return {
    ...about,
    before,
    sites: (Array.isArray(sites) ? sites : []) as ISite[],
    rules: rules as AgentRules,
  };
};
