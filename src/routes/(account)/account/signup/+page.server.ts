import { RegistrationQuery } from "$lib/server/db/query";
import type { PageServerLoadEvent } from "./$types";

/** The registration behind a confirmed link, or nothing when it was used. */
export const load = async ({ url }: PageServerLoadEvent) => {
  const found = await new RegistrationQuery().findReady(
    url.searchParams.get("uid"),
  );
  return {
    register: found && { uid: found.uid, name: found.name, email: found.email },
  };
};
