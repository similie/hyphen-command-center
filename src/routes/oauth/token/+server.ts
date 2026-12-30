import { exchangeCode, programBehind, renew } from "$lib/server/db/query";
import {
  answerProgram,
  issuerOf,
  OAuthError,
  readForm,
  resourceOf,
} from "$lib/server/oauth";
import type { RequestHandler } from "@sveltejs/kit";

/** A program that somebody let in gets its access here, and new access every hour. */
export const POST: RequestHandler = (event) =>
  answerProgram(async () => {
    const form = await readForm(event);
    const program = await programBehind(event, form);
    const issuer = issuerOf(event, await event.locals.config());
    if (form.resource !== undefined && (!issuer || form.resource !== resourceOf(issuer))) {
      throw new OAuthError("invalid_target", "Hyphen only gives access to itself");
    }
    if (form.grant_type === "authorization_code") return exchangeCode(program, form);
    if (form.grant_type === "refresh_token") return renew(program, form.refresh_token);
    throw new OAuthError(
      "unsupported_grant_type",
      "Hyphen knows authorization_code and refresh_token",
    );
  });
