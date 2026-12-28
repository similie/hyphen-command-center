import { isEmail, isPassword, MIN_USERNAME_LENGTH } from "$lib";
import { readBody } from "$lib/server";
import { mayUseSetup, setUp, UserQuery } from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

const textIn = (value: unknown, max: number) => {
  const text = typeof value === "string" ? value.trim() : "";
  return text.length <= max ? text : "";
};
/** Only the start of it: people copy the whole address of a page. */
const originIn = (value: unknown) => {
  const url = URL.parse(textIn(value, 500));
  return url && /^https?:$/.test(url.protocol) && url.origin.length <= 128
    ? url.origin
    : "";
};

/** The first person of a new install, who becomes its admin. */
export const POST: RequestHandler = async (event) => {
  const body = (await readBody(event)) ?? {};
  await mayUseSetup(body.code);

  const { password } = body;
  const name = textIn(body.name, 150);
  const email = textIn(body.email, 150).toLowerCase();
  const username = textIn(body.username, 150);
  const siteName = textIn(body.siteName, 64);
  const applicationURL = originIn(body.applicationURL);
  if (!name) throw error(400, "Fill in your name");
  if (!isEmail(email)) throw error(400, "Fill in an email address");
  if (username.length < MIN_USERNAME_LENGTH) {
    throw error(400, "A username needs at least 8 characters");
  }
  if (!isPassword(password)) {
    throw error(400, "A password needs at least 8 characters");
  }
  if (!siteName) throw error(400, "Fill in a name for this install");
  if (!applicationURL) {
    throw error(400, "Fill in the address people open, with https://");
  }

  const user = await setUp({
    name,
    email,
    username,
    password,
    siteName,
    applicationURL,
  });
  // Whoever can read the server's log needs no code by email.
  await new UserQuery().startSession(event, user, {
    code: true,
    issued: Date.now(),
  });
  return json({ success: true });
};
