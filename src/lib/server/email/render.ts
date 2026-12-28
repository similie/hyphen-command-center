import type { Message } from "./messages";

/**
 * Emails are tables with inline styles and no images, because that is what
 * every mail app shows, also with pictures turned off.
 */
const FONT = "font-family:Geist,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;";
const MONO = "font-family:'Geist Mono',Menlo,Consolas,monospace;";
const TEXT = `${FONT}font-size:16px;line-height:25px;color:#12303c;margin:0 0 14px`;
const CELL = `${FONT}font-size:15px;padding:9px 0;border-bottom:1px solid #dbe5e8;`;
const TABLE = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"`;

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const safe = (text: string) =>
  text.replace(/[&<>"']/g, (character) => ENTITIES[character]);

/** Where the email comes from, for the last line. */
export type Sender = { site: string; host: string };

const paragraph = (text: string) => `<p style="${TEXT}">${safe(text)}</p>`;

const button = ({ label, href }: NonNullable<Message["button"]>) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 22px"><tr><td style="background:#003245;border-radius:8px"><a href="${safe(href)}" style="display:inline-block;padding:14px 22px;${FONT}font-size:16px;font-weight:500;color:#ffffff;text-decoration:none">${safe(label)}</a></td></tr></table>`;

const factTable = (facts: NonNullable<Message["facts"]>) =>
  `${TABLE} style="margin:0 0 16px">${facts
    .map(
      ([name, value]) =>
        `<tr><td style="${CELL}color:#4d6670">${safe(name)}</td><td align="right" style="${CELL}color:#12303c">${safe(value)}</td></tr>`,
    )
    .join("")}</table>`;

const group = ({ title, about, facts, more }: NonNullable<Message["groups"]>[number]) =>
  [
    `<h2 style="${FONT}font-size:17px;line-height:24px;font-weight:600;color:#003245;margin:20px 0 6px">${safe(title)}</h2>`,
    about && paragraph(about),
    factTable(facts),
    more && paragraph(more),
  ]
    .filter(Boolean)
    .join("\n");

export const toHtml = (message: Message, sender: Sender) => {
  const { subject, heading, lines = [], code, facts, advice, note } = message;
  const body = [
    `<h1 style="${FONT}font-size:26px;line-height:32px;font-weight:600;letter-spacing:-.02em;color:#003245;margin:0 0 14px">${safe(heading)}</h1>`,
    ...lines.map(paragraph),
    code &&
      `<p style="${MONO}font-size:42px;line-height:52px;letter-spacing:.12em;font-weight:500;color:#003245;margin:4px 0 18px">${safe(code)}</p>`,
    facts?.length && factTable(facts),
    ...(message.groups ?? []).map(group),
    advice && paragraph(advice),
    message.button && button(message.button),
    `<p style="${FONT}font-size:14px;line-height:21px;color:#4d6670;margin:0">${safe(note)}</p>`,
  ].filter(Boolean);
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${safe(subject)}</title></head>
<body style="margin:0;padding:0;background:#eef2f3">
${TABLE} style="background:#eef2f3"><tr><td align="center" style="padding:32px 14px">
${TABLE} style="max-width:520px;background:#ffffff;border-radius:12px">
<tr><td style="padding:26px 30px 0;${FONT}font-size:15px;font-weight:600;color:#003245">${safe(sender.site)}</td></tr>
<tr><td style="padding:26px 30px 30px">
${body.join("\n")}
</td></tr></table>
<p style="${FONT}font-size:13px;line-height:20px;color:#4d6670;margin:18px 0 0">${safe(sentBy(sender))}</p>
</td></tr></table>
</body>
</html>`;
};

const sentBy = ({ site, host }: Sender) => `Sent by ${site} at ${host}`;

const listed = (facts: NonNullable<Message["facts"]>) =>
  facts.map(([name, value]) => `${name}: ${value}`).join("\n");

/** The same email for apps that show only text. */
export const toText = (message: Message, sender: Sender) =>
  [
    message.heading,
    ...(message.lines ?? []),
    message.code,
    message.facts && listed(message.facts),
    ...(message.groups ?? []).map(({ title, about, facts, more }) =>
      [title, about, listed(facts), more].filter(Boolean).join("\n"),
    ),
    message.advice,
    message.button && `${message.button.label}:\n${message.button.href}`,
    message.note,
    sentBy(sender),
  ]
    .filter(Boolean)
    .join("\n\n");
