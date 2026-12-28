import { dev } from "$app/environment";
import { error } from "@sveltejs/kit";

/** The shared parts, the states and the emails, only while developing. */
export const load = () => {
  if (!dev) error(404, "Not found");
};
