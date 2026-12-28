import { isPassword } from "$lib";
import { readBody, siteUrl } from "$lib/server";
import { UserQuery } from "$lib/server/db/query";
import { error, type RequestHandler, json } from "@sveltejs/kit";

/** Changes your own password. */
export const PATCH: RequestHandler = async (event) => {
  const { password } = (await readBody(event)) ?? {};
  const session = await event.locals.auth();
  if (!session) {
    throw error(401, "Unauthorized");
  }
  if (session.user.uid !== event.params.uid) {
    throw error(403, "Send them a link to choose a password instead");
  }
  if (!isPassword(password)) {
    throw error(400, "A password needs at least 8 characters");
  }

  const query = new UserQuery(session.user);
  if (await query.validPassword(password, session.user.uid)) {
    throw error(400, "Please choose a different password");
  }
  const user = await query.updatePassword(password, session.user.uid);
  // This ended every session, so this browser needs a new one.
  await query.renewSession(event, session, Date.now());
  const config = await event.locals.config();
  // Nobody needs to hear that they chose their first one.
  if (config && !session.user.resetPassword) {
    // The answer doesn't wait for the email.
    void UserQuery.tellPasswordChanged(user, config, siteUrl(event, config));
  }
  return json(user);
};

/** Emails someone a link to choose a new password. */
export const POST: RequestHandler = async (event) => {
  const session = await event.locals.auth();
  const config = await event.locals.config();
  if (!session || !config) {
    throw error(401, "Unauthorized");
  }
  const { sent, link } = await new UserQuery(session.user).sendResetLink(
    session.user,
    event.params.uid,
    config,
    siteUrl(event, config),
  );
  return json({ sent, ...UserQuery.linkFor(session.user, sent, link) });
};
