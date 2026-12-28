import { SendJsonError, SendJson } from "$lib/server";
import { readSignInStep } from "$lib/server/sign-in-step";
import { countTry } from "$lib/server/utils/tries";
import { OtpQuery, UserQuery } from "$lib/server/db/query";
import { type RequestHandler } from "@sveltejs/kit";

export const POST: RequestHandler = async (event) => {
  const step = await readSignInStep(event);
  const user = step && (await new UserQuery().findOne({ uid: step.uid }));
  const config = await event.locals.config();
  if (!user || !config) {
    return SendJsonError(401, "Please sign in again");
  }
  const otpQuery = new OtpQuery();
  const recent = await otpQuery.count({
    userId: user.uid,
    created_at: OtpQuery.createdAtSearch(1),
  });
  if (recent) {
    return SendJson({ otp: false });
  }
  if (await countTry(event, "send-code", user.uid)) {
    return SendJsonError(429, "Too many tries. Please wait an hour");
  }
  await otpQuery.loginOtp(user, config);
  return SendJson({ otp: true });
};
