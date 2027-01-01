import type { ShownPage } from "$lib/public-page";
import { askPage } from "$lib/server/public-page";
import { error, type ServerLoad } from "@sveltejs/kit";

export const load: ServerLoad = async (event) => {
  const answer = await askPage(event, "shown", "no-cache");
  if (answer.status === 404) error(404, "Not Found");
  if (!answer.ok) error(503, "Not now");
  event.setHeaders({ "cache-control": "private, no-cache" });
  return { shown: (await answer.json()) as ShownPage, now: Date.now() };
};
