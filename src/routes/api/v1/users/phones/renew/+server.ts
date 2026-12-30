import { readBody } from "$lib/server";
import { renewPhone } from "$lib/server/db/query";
import { json, type RequestHandler } from "@sveltejs/kit";

/** A new session for a phone, and the key for the next one. */
export const POST: RequestHandler = async (event) => {
  const { key } = (await readBody(event)) ?? {};
  return json({ key: await renewPhone(event, key) });
};
