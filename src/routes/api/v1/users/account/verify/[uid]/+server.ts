import { SendRedirect } from "$lib/server";
import { APPLICATION_ROUTING } from "$lib";
import { RegistrationQuery } from "$lib/server/db/query";
import { type RequestHandler } from "@sveltejs/kit";

/** The link from the email. The page it leads to says so when it was used. */
export const GET: RequestHandler = async (event) => {
  const routing = APPLICATION_ROUTING();
  const rq = new RegistrationQuery();
  const register = await rq.findActive(event.params.uid);
  if (!register) {
    return SendRedirect(routing.ACCOUNTS.signup);
  }
  if (!register.verified) {
    await rq.update({ verified: true }, { uid: register.uid });
  }
  return SendRedirect(routing.ACCOUNTS.signup, { uid: register.uid });
};
