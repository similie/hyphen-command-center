import { APPS_PATH } from "$lib/apps";
import { apiUrl, callApi } from "$lib/server";
import { appBehind, noteAppUsed } from "$lib/server/db/query";
import { signAppCall } from "$lib/server/session-token";
import { json, type RequestHandler } from "@sveltejs/kit";

export const trailingSlash = "ignore";

const refuse = (status: 401 | 403, message: string) =>
  json(
    { message },
    { status, headers: status === 401 ? { "www-authenticate": 'Bearer realm="Hyphen"' } : {} },
  );

/**
 * Where programs with a key come in, mostly through the SDK. This looks at the
 * key, and the API answers. A cookie or a key in the address opens nothing.
 */
const handler: RequestHandler = async ({ request, locals, url }) => {
  const said = request.headers.get("authorization") ?? "";
  const [, key] = /^Bearer +(\S+) *$/i.exec(said) ?? [];
  const app = await appBehind(key);
  if (!app) {
    return refuse(
      401,
      key
        ? "This key doesn't work, or not any more. An admin makes a new one in Command Center, under Apps."
        : "Send the key of the app as: Authorization: Bearer <key>. An admin makes one in Command Center, under Apps.",
    );
  }
  if (app.ended) {
    return refuse(401, "The time of this key ran out. An admin makes a new one in Command Center, under Apps.");
  }
  if (app.paused) {
    return refuse(403, "This app is paused. An admin lets it in again in Command Center, under Apps.");
  }
  noteAppUsed(app.id);
  const { id, name, may, sites } = app;
  return callApi(request, {
    base: `${apiUrl(await locals.config())}apps/v1`,
    path: url.pathname.slice(APPS_PATH.length) + url.search,
    session: signAppCall({ id, name, may, sites }),
  });
};

export const GET = handler;
/** A program that listens waits here for a while. It changes nothing but how far it is. */
export const POST = handler;
export const DELETE = handler;
