import { isEmail, type Registration } from "$lib";
import { siteUrl } from "$lib/server";
import { SendJsonError, SendJson } from "$lib/server";
import { countTry } from "$lib/server/utils/tries";
import { RegistrationQuery, UserQuery } from "$lib/server/db/query";
import { type RequestHandler } from "@sveltejs/kit";

const NOT_SENT = "Failed to send validation email";

export const POST: RequestHandler = async (event) => {
  const config = await event.locals.config();
  if (!config?.publicSite) {
    return SendJsonError(403, "This site is not open for registration");
  }

  const body = await event.request.json().catch(() => null);
  const { name, email } = (body ?? {}) as Partial<Registration>;
  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    !name.trim() ||
    name.length > 100 ||
    !isEmail(email)
  ) {
    return SendJsonError(403, "Invalid registration");
  }

  if (await countTry(event, "sign-up", email)) {
    return SendJsonError(429, "Too many tries. Wait an hour");
  }

  // Whoever asks hears the same, whether the address is known here or not. The
  // first time one email goes out, and none for an hour after that.
  const rq = new RegistrationQuery();
  const pending = await rq.findPending(email);
  if (pending && !rq.readyResend(pending.emailSent)) {
    return SendJson({ ok: true });
  }
  const url = siteUrl(event, config);
  if (
    !pending &&
    ((await rq.alreadyRegistered(email)) ||
      (await new UserQuery().count({ email })))
  ) {
    return (await rq.tellAccountExists(email, config, url))
      ? SendJson({ ok: true })
      : SendJsonError(500, NOT_SENT);
  }

  const registration =
    pending ?? ((await rq.generate({ name, email })) as Registration);
  const issued = await rq.issueValidation(registration, config, url);
  if (issued.sent) {
    return SendJson({ ok: true });
  }
  if (!pending) {
    await rq.destroy({ uid: registration.uid });
  }
  return SendJsonError(500, NOT_SENT);
};
