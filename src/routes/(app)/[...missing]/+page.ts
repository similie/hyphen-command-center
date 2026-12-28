import { error } from "@sveltejs/kit";

/** Any other address, so that a missing page still has the navigation. */
export const load = () => error(404, "Not found");
