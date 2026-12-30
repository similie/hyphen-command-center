import { leave, programBehind, UserQuery } from "$lib/server/db/query";
import { answerProgram, readForm } from "$lib/server/oauth";
import type { UUID } from "$lib/types";
import type { RequestHandler } from "@sveltejs/kit";

/** Somebody removed Hyphen in a program. The answer is the same when nothing was there. */
export const POST: RequestHandler = (event) =>
  answerProgram(async () => {
    const form = await readForm(event);
    const ended = await leave(await programBehind(event, form), form.token);
    if (ended) {
      const config = await event.locals.config();
      await new UserQuery().keepBackFor(config, ended.person as UUID, [ended.uid]);
    }
    return {};
  });
