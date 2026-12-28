import { UserRoles, type LoginResponse } from "$lib";
import { startSignInStep } from "$lib/server/sign-in-step";
import { countTry } from "$lib/server/utils/tries";
import { UserQuery, OtpQuery } from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

const answer = (body: Partial<LoginResponse>, status = 200) =>
  json({ success: false, ...body }, { status });

export const POST: RequestHandler = async (event) => {
  const issued = Date.now();
  const { identifier, password } = await event.request.json();
  const uQuery = new UserQuery();
  const user = await uQuery.login(event, { identifier, password });
  if (user === "limited") {
    return answer({ limited: true }, 429);
  }
  if (!user) {
    throw error(401, "Wrong username or password");
  }
  if (user.role < UserRoles.USER) {
    return answer({ pending: true }, 403);
  }

  const config = await event.locals.config();
  const askCode = config?.twoFactorAuth ?? true;
  const trusted = await UserQuery.isTrustedBrowser(event, user.uid);
  if (askCode && !trusted) {
    if (!config) {
      throw error(500, "The site settings could not be read");
    }
    if (await countTry(event, "send-code", user.uid)) {
      return answer({ limited: true }, 429);
    }
    await new OtpQuery().loginOtp(user, config);
    await startSignInStep(event, { uid: user.uid, issued });
    return answer({ code: true });
  }

  const started = await uQuery.startSession(event, user, {
    code: trusted,
    issued,
  });
  if (!started) {
    throw error(401, "Wrong username or password");
  }
  return answer({ success: true, user });
};
