import { siteUrl } from "$lib/server";
import { InvitationQuery, UserQuery } from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

/** Sends the invitation again, with a new link. */
export const POST: RequestHandler = async (event) => {
  const editor = await UserQuery.isAdmin(event);
  const config = await event.locals.config();
  if (!editor || !config) {
    throw error(401, "Unauthorized");
  }
  const url = siteUrl(event, config);
  return json(
    await new InvitationQuery().again(editor, event.params.uid, config, url),
  );
};

/** Withdraws it. The link stops working. */
export const DELETE: RequestHandler = async (event) => {
  const editor = await UserQuery.isAdmin(event);
  if (!editor) {
    throw error(401, "Unauthorized");
  }
  return json(await new InvitationQuery().withdraw(editor, event.params.uid));
};
