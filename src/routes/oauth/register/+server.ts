import { readBody } from "$lib/server";
import { registerProgram } from "$lib/server/db/query";
import { answerProgram, OAuthError } from "$lib/server/oauth";
import { countTry } from "$lib/server/utils/tries";
import type { RequestHandler } from "@sveltejs/kit";

/** A program asks for a client ID. It gets nothing else until a person lets it in. */
export const POST: RequestHandler = (event) =>
  answerProgram(async () => {
    const body = await readBody(event);
    if (await countTry(event, "register", "everyone")) {
      throw new OAuthError("temporarily_unavailable", "Too many programs asked. Try again in an hour", 429);
    }
    return registerProgram(body);
  }, 201);
