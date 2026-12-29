import { SystemEmail, type EmailTemplateContent } from "$lib/server/email";
import type { EmailedProblem } from "$lib/server/email/problems";
import { UserRoles } from "$lib/types";
import { dev } from "$app/environment";
import { error } from "@sveltejs/kit";

const TIMOR = { id: "1", name: "Timor-Leste", timezone: "Asia/Dili" };
const sample = (
  name: string,
  kind: EmailedProblem["kind"],
  detail: EmailedProblem["detail"] = {},
  site: EmailedProblem["site"] = TIMOR,
): EmailedProblem => ({
  id: name,
  kind,
  sensor: "",
  detail,
  startedAt: new Date(Date.now() - 25 * 60_000).toISOString(),
  device: { id: name, name },
  site,
});

/** Every email with made-up details, written by the code that sends them. */
export const load = async (event) => {
  if (!dev) throw error(404, "Not found");
  const config = await event.locals.config();
  if (!config) throw error(500, "No settings");
  const href = `${config.applicationURL}/account/example`;
  const samples: {
    name: string;
    when: string;
    template: EmailTemplateContent;
  }[] = [
    {
      name: "Invitation",
      when: "When someone is invited",
      template: {
        templateName: "account",
        data: {
          config,
          href,
          role: UserRoles.MANAGER,
          invitedBy: "Site administrator",
        },
      },
    },
    {
      name: "Let in",
      when: "When someone who asked to join is let in",
      template: {
        templateName: "approved",
        data: { config, href, role: UserRoles.USER },
      },
    },
    {
      name: "Confirm email",
      when: "After creating an account",
      template: { templateName: "verify", data: { config, href } },
    },
    {
      name: "Account exists",
      when: "After creating an account with an address that has one",
      template: { templateName: "exists", data: { config, href } },
    },
    {
      name: "Sign-in code",
      when: "At each new sign-in",
      template: {
        templateName: "otp",
        data: { config, passcode: "48291", expire: 5 },
      },
    },
    {
      name: "Password reset",
      when: "When a reset link is requested",
      template: { templateName: "password", data: { config, href } },
    },
    {
      name: "Password changed",
      when: "After any password change",
      template: { templateName: "changed", data: { config, href, at: new Date() } },
    },
    {
      name: "Address changed",
      when: "To the old address, when it is changed",
      template: {
        templateName: "moved",
        data: { config, by: "Site administrator", at: new Date() },
      },
    },
    {
      name: "Account changed",
      when: "When someone's email address or username is changed",
      template: {
        templateName: "details",
        data: {
          config,
          href,
          by: "Site administrator",
          email: "you@example.org",
          username: "field.lead",
        },
      },
    },
    {
      name: "One device problem",
      when: "Ten minutes after it started, if nobody took it",
      template: {
        templateName: "problems",
        data: {
          config,
          at: Date.now(),
          problems: [
            sample("Viqueque", "battery", { value: 24, below: 30, solar: 1.2 }),
          ],
        },
      },
    },
    {
      name: "Several device problems",
      when: "When more start within ten minutes",
      template: {
        templateName: "problems",
        data: {
          config,
          at: Date.now(),
          problems: [
            ...["Laga", "Baucau", "Lautem", "Viqueque"].map((name) =>
              sample(name, "offline"),
            ),
            sample("Kampala 2", "no_reading", { name: "Soil", readings: ["Moisture"] }, null),
          ],
        },
      },
    },
    {
      name: "Every device silent",
      when: "When the whole fleet stops at once",
      template: {
        templateName: "problems",
        data: {
          config,
          at: Date.now(),
          problems: ["Laga", "Baucau", "Lautem"].map((name) => sample(name, "offline")),
          together: { since: new Date().toISOString(), connected: true },
        },
      },
    },
  ];
  return {
    emails: await Promise.all(
      samples.map(async ({ name, when, template }) => ({
        name,
        when,
        ...(await SystemEmail.render(template)),
      })),
    ),
  };
};
