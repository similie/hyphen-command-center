import type { ValidOTP } from "$lib";
import { SendJsonError } from "$lib/server";
import { endSignInStep, readSignInStep } from "$lib/server/sign-in-step";
import { countTry, uncountTry } from "$lib/server/utils/tries";
import { OtpQuery, UserQuery } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

export const POST: RequestHandler = async (event) => {
  const { code } = await event.request.json();
  const step = await readSignInStep(event);
  if (!step) {
    return SendJsonError(401, "Please sign in again");
  }
  if (await countTry(event, "code", step.uid)) {
    return SendJsonError(429, "Too many tries. Please wait an hour");
  }
  if (!(await new OtpQuery().useCode(step.uid, code))) {
    return SendJsonError(403, "Invalid OTP Provided");
  }

  await uncountTry(event, "code", step.uid);
  await endSignInStep(event);
  const uq = new UserQuery();
  const user = await uq.findOne({ uid: step.uid });
  const { issued } = step;
  const started =
    user && (await uq.startSession(event, user, { code: true, issued }));
  if (!started) {
    return SendJsonError(401, "Please sign in again");
  }
  return json({ otp: true } satisfies ValidOTP);
};
