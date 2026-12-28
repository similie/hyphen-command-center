import { isPassword, UserRoles, type UserModel } from "$lib";
import { SendJsonError } from "$lib/server";
import {
  InvitationQuery,
  isNewInstall,
  RegistrationQuery,
  UserQuery,
} from "$lib/server/db/query";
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

/** Finishes an account, after signing up or with the link of an invitation. */
export const POST: RequestHandler = async (event) => {
  const body = await event.request.json().catch(() => null);
  const invited = body?.token !== undefined;
  const session = await event.locals.auth();
  if (!invited && session?.user && session.user.role !== UserRoles.ADMIN) {
    throw error(403, "Unauthorized");
  }

  const rq = new RegistrationQuery();
  const iq = new InvitationQuery();
  const registration = invited
    ? await iq.findBySecret(body.token)
    : await rq.findReady(body?.uid);
  // The first person comes in through the setup, with the code from the log.
  if (!registration || (await isNewInstall())) {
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
  if (await iq.hasAccount(registration.email)) {
    return SendJsonError(400, "This email address has an account already");
  }

  const claimed = invited
    ? await iq.claim(body.token)
    : await rq.claim(registration.uid);
  if (!claimed) {
    throw error(401, "Unauthorized");
  }
  try {
    const user = await query.createOne(
      {
        ...details,
        // Files added while signing up belong to this id already.
        uid: registration.uid,
        email: registration.email,
        role: invited
          ? registration.role!
          : UserQuery.signUpRole(await event.locals.config()),
      },
      false,
    );
    await iq
      .closeOthers(registration.email, registration.uid)
      .catch((e) => console.error("Other invitations stay open:", e.message));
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
