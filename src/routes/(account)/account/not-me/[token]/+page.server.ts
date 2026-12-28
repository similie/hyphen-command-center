import { UserQuery } from "$lib/server/db/query";
import type { PageServerLoadEvent } from "./$types";

// Opening the page changes nothing: mail apps open links to check them.
export const load = async ({ params }: PageServerLoadEvent) => ({
  token: (await UserQuery.findNotMeLink(params.token)) && params.token,
});
