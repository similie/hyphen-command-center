import { askPage } from "$lib/server/public-page";
import type { RequestHandler } from "@sveltejs/kit";

/** One value over a day, a week, a month or a year. */
export const GET: RequestHandler = (event) => askPage(event, "history", "max-age=30");
