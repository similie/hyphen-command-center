import type { RequestEvent } from "@sveltejs/kit";
import { keepBack } from "./agent-orders";
import { UserQuery } from "./db/query";

/** What these apps still have waiting for a device doesn't go out any more. */
export const keepAppsBack = async (event: RequestEvent, uids: string[]) =>
  keepBack(await event.locals.config(), UserQuery.getSession(event), uids, "apps");
