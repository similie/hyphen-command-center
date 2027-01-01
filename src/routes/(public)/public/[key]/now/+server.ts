import { askPage } from "$lib/server/public-page";
import type { RequestHandler } from "@sveltejs/kit";

/** The last values, for a page that is open already. */
export const GET: RequestHandler = (event) => askPage(event, "shown", "no-cache");
