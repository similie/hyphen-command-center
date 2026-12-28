import { SendJson, SendJsonError, siteUrl } from "$lib/server";
import { UserQuery } from "$lib/server/db/query";
import { type RequestHandler } from "@sveltejs/kit";

export const POST: RequestHandler = async (event) => {
  const { token } = (await event.request.json().catch(() => null)) ?? {};
  const config = await event.locals.config();
  const done =
    typeof token === "string" &&
    token &&
    config &&
    (await new UserQuery().undoPasswordChange(
      token,
      config,
      siteUrl(event, config),
    ));
  return done ? SendJson(done) : SendJsonError(400, "Invalid Request");
};
