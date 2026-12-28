import { SystemEmail, type EmailTemplateContent } from "$lib/server/email";
import { UserRoles } from "$lib/types";
import { dev } from "$app/environment";
import { error } from "@sveltejs/kit";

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
          username: "sampleperson",
          role: UserRoles.MANAGER,
          invitedBy: "Site administrator",
        },
      },
    },
    {
      name: "Confirm email",
      when: "After creating an account",
      template: { templateName: "verify", data: { config, href } },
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
      name: "Device problem",
      when: "Not sent yet",
      template: {
        templateName: "problem",
        data: {
          config,
          href,
          device: "Viqueque",
          problem: "battery low",
          online: true,
          facts: [
            ["Battery", "24%, falling for 9 h"],
            ["Solar", "1.2 V"],
            ["Site", "Timor-Leste, 11:17 local"],
          ],
          advice:
            "Start with the solar panel: clean it and check for new shade.",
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
