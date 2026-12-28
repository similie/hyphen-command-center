import { InvitationQuery } from "$lib/server/db/query";
import type { PageServerLoadEvent } from "./$types";

/** The invitation behind the link, or nothing when it doesn't work any more. */
export const load = async ({ params }: PageServerLoadEvent) => {
  const found = await new InvitationQuery().findBySecret(params.token);
  return {
    token: params.token,
    invitation: found && {
      name: found.name,
      email: found.email,
      role: found.role,
    },
  };
};
