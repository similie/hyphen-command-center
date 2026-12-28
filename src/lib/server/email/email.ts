import { loadServerI18n } from "$lib/i18n";
import { EmailQuery } from "$lib/server/db/query";
import { EmailTransport } from "./transport";
import {
  MESSAGES,
  siteName,
  type Message,
  type MessageData,
  type MessageName,
} from "./messages";
import { toHtml, toText } from "./render";

export type EmailTemplateContent = {
  [Name in MessageName]: { templateName: Name; data: MessageData[Name] };
}[MessageName];
export type EmailContent = { subject: string; html: string; text: string };

const hostOf = (address: string) => {
  try {
    return new URL(address).host;
  } catch {
    return address;
  }
};

export class SystemEmail {
  private static readonly FROM: string =
    process.env.DEFAULT_EMAIL_ADDRESS || "info@similie.org";

  public static async render({
    templateName,
    data,
  }: EmailTemplateContent): Promise<EmailContent> {
    await loadServerI18n();
    const write = MESSAGES[templateName] as (values: typeof data) => Message;
    if (!write) {
      throw new Error(`There is no email called ${templateName}`);
    }
    const message = write(data);
    const { config } = data;
    const sender = {
      site: siteName(config),
      host: hostOf(config.applicationURL),
    };
    return {
      subject: message.subject,
      html: toHtml(message, sender),
      text: toText(message, sender),
    };
  }

  public static async send(to: string, template: EmailTemplateContent) {
    const content = await this.render(template);
    const eq = new EmailQuery();
    // Emails carry codes and links, so only what was sent to whom is kept.
    const email = await eq.createOne({
      email: to,
      templateProps: { templateName: template.templateName },
    });

    try {
      const results = await this.sendMail(to, content);
      email && (await eq.update({ sent: true }, { uid: email?.uid }));
      return results;
    } catch (e: any) {
      console.error("Email sending error", e.message);
      email &&
        (await eq.update(
          { sent: false, error: e.message },
          { uid: email?.uid },
        ));
    }

    return null;
  }

  private static sendMail(to: string, content: EmailContent) {
    const transporter = EmailTransport.transport;
    return new Promise((resolve, reject) => {
      transporter.sendMail(
        { from: this.FROM, to, ...content },
        (err: Error | null, data: any) => {
          if (err) {
            return reject(err);
          }
          resolve(data);
        },
      );
    });
  }
}
