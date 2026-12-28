import { UserQuery } from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

/** Ends every session of someone who lost a phone or a laptop. */
export const POST: RequestHandler = async (event) => {
  const editor = await UserQuery.isAdmin(event);
  if (!editor) {
    throw error(401, "Unauthorized");
  }
  await new UserQuery().signOutPerson(editor, event.params.uid);
  return json({ ok: true });
};
