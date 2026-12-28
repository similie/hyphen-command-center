import { emailsIn } from "$lib/problems";
import { ConfigQuery, SITE_KEY, UserQuery } from "$lib/server/db/query";
import type { EmailTemplateContent } from "$lib/server/email/email";
import type { ProblemsEmail } from "$lib/server/email/problems";

/** After this it says what was, not what is. The page has it all. */
const TOO_LATE = 6 * 60 * 60_000;

/** Who gets an email about these problems, and what is in it. */
export const problemEmails = async ({
  at,
  problems,
  together,
}: ProblemsEmail): Promise<{ to: string[]; template?: EmailTemplateContent }> => {
  if (Date.now() - at > TOO_LATE) return { to: [] };
  // Read again, because somebody may have changed a switch a moment ago.
  const config = await new ConfigQuery().getSiteConfig(SITE_KEY);
  const emails = emailsIn(config.problemEmails);
  const wanted = problems.filter(({ kind }) => emails[kind]);
  if (!wanted.length) return { to: [] };
  const all = wanted.some(({ kind }) => kind === "offline") ? together : null;
  return {
    to: await new UserQuery().emailsAboutDevices(),
    template: {
      templateName: "problems",
      data: { config, at, problems: wanted, together: all },
    },
  };
};
