import { isNewInstall } from "$lib/server/db/query";
import { redirect } from "@sveltejs/kit";

/** Only there until somebody is. */
export const load = async () => {
  if (!(await isNewInstall())) throw redirect(303, "/");
};
