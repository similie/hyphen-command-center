import { dev } from "$app/environment";
import { error } from "@sveltejs/kit";

/** The shared components side by side, only while developing. */
export const load = () => {
  if (!dev) error(404, "Not found");
};
