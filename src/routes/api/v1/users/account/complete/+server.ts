import { isPassword, UserRoles, type UserModel } from "$lib";
import { SendJsonError } from "$lib/server";
import { UserQuery, RegistrationQuery } from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

const isText = (value: unknown) =>
  typeof value === "string" && !!value.trim() && value.length <= 150;
const isOptionalText = (value: unknown) =>
  value == null || typeof value === "string";

/** What people may decide about their own new account. */
const chosenDetails = (body: any): Partial<UserModel> | null => {
  const { name, username, password, phone, bio, avatar } = body;
  const valid =
    isText(name) &&
    isText(username) &&
    isPassword(password) &&
    [phone, bio, avatar].every(isOptionalText);
  return valid ? { name, username, password, phone, bio, avatar } : null;
};

export const POST: RequestHandler = async (event) => {
  const session = await event.locals.auth();
  if (session?.user && session.user.role !== UserRoles.ADMIN) {
    throw error(403, "Unauthorized");
  }

  const body = await event.request.json().catch(() => null);
  const rq = new RegistrationQuery();
  const registration = await rq.findReady(body?.uid);
  if (!registration) {
    throw error(401, "Unauthorized");
  }

  const details = chosenDetails(body);
  if (!details) {
    return SendJsonError(400, "Some account details are missing or invalid");
  }
  const query = new UserQuery();
  if (await query.count({ username: details.username })) {
    return SendJsonError(400, "This username is taken");
  }

  if (!(await rq.claim(registration.uid))) {
    throw error(401, "Unauthorized");
  }
  try {
    const user = await query.createOne(
      {
        ...details,
        // Files added while signing up belong to this id already.
        uid: registration.uid,
        email: registration.email,
        role: UserQuery.signUpRole(await event.locals.config()),
      },
      false,
    );
    // Opening the emailed link proved the address, like a code would.
    const started = await query.startSession(event, user, {
      code: true,
      issued: Date.now(),
    });
    return json({ success: true, user, ...(!started && { pending: true }) });
  } catch (e: any) {
    console.error("Account creation failed", e.message);
    await rq.release(registration.uid);
    throw error(500, "Account creation failed");
  }
};
