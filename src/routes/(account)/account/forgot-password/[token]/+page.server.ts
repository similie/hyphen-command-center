import { UserQuery } from "$lib/server/db/query";
import { VerificationContext } from "$lib/types";
import type { PageServerLoadEvent } from "./$types";

export const load = async ({ params }: PageServerLoadEvent) => {
  const link = await UserQuery.findPasswordLink(params.token);
  return {
    token: link && params.token,
    invited: link?.context === VerificationContext.INVITATION,
  };
};
