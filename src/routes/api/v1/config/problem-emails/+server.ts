import { UserRoles } from "$lib";
import { emailsIn, KINDS } from "$lib/problems";
import { readBody } from "$lib/server";
import { ConfigQuery, UserQuery } from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

/** Which device problems are emailed, for everyone who looks after devices. */
export const PUT: RequestHandler = async (event) => {
  const body = await readBody(event);
  const user = await UserQuery.sessionUser(event);
  if (!user || user.role < UserRoles.USER_MANAGER) {
    throw error(401, "Unauthorized");
  }
  const changes = Object.entries(
    body && typeof body === "object" && !Array.isArray(body) ? body : {},
  );
  const valid = changes.every(
    ([kind, on]) => KINDS.some((one) => one === kind) && typeof on === "boolean",
  );
  if (!changes.length || !valid) {
    throw error(400, "Say for a kind of problem whether it is emailed");
  }
  const config = await new ConfigQuery().switchEmails(
    Object.fromEntries(changes) as Record<string, boolean>,
  );
  return json(emailsIn(config.problemEmails));
};
