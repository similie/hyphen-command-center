import type { UUID } from "$lib";
import { AppDocsQuery, UserQuery } from "$lib/server/db/query";
import { error, isHttpError, type RequestHandler } from "@sveltejs/kit";

export const GET: RequestHandler = async (event) => {
  try {
    const uid = event.params.uid as UUID;
    const query = new AppDocsQuery();
    const sessionUser = await UserQuery.sessionUser(event);
    if (!(await query.validRole(sessionUser, uid))) {
      throw error(401, "Unauthorized");
    }
    return await query.pipeFile(uid, event.url.searchParams.get("size") || "md");
  } catch (e: any) {
    if (isHttpError(e)) {
      throw e;
    }
    console.error("Error opening a document:", e);
    throw error(500, "Internal Server Error");
  }
};
