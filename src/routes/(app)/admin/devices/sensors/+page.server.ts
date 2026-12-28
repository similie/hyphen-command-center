import { redirect } from "@sveltejs/kit";

/** The address the sensors had before. */
export const load = () => redirect(308, "/sensors");
