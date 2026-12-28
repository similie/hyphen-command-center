import { isPassword } from "$lib";
import { SendJsonError, SendJson } from "$lib/server";
import { UserQuery } from "$lib/server/db/query";
import { type RequestHandler } from "@sveltejs/kit";

export const POST: RequestHandler = async (event) => {
  const { token, password } = await event.request.json();

  if (typeof token !== "string" || !token || !isPassword(password)) {
    return SendJsonError(400, "Invalid Request");
  }
  const link = await UserQuery.usePasswordLink(token);
  if (!link) {
    return SendJsonError(400, "Invalid Request");
  }
  if (link.expired) {
    return SendJson({ ok: false, message: "Request Token expired" });
  }
  await new UserQuery().updatePassword(password, link.userId);
  return SendJson({ ok: true });
};
