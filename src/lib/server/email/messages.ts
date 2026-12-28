import { t } from "$lib/i18n";
import { UserRoles, type SiteConfig } from "$lib/types";

/** One email. All of it is plain text; render.ts makes it safe to show. */
export type Message = {
  subject: string;
  heading: string;
  lines?: string[];
  /** Shown large, to read or copy at a glance. */
  code?: string;
  facts?: [name: string, value: string][];
  advice?: string;
  button?: { label: string; href: string };
  note: string;
};

type Site = { config: SiteConfig };
type Link = Site & { href: string };

export const siteName = (config: SiteConfig) =>
  `${config.siteName || "Hyphen"} Command Center`;

const JOINS_AS: Partial<Record<UserRoles, string>> = {
  [UserRoles.USER]: "You'll be able to see the devices and their data.",
  [UserRoles.MANAGER]:
    "You'll be able to look after devices and flash firmware.",
  [UserRoles.USER_MANAGER]:
    "You'll be able to look after devices, and the people who use them.",
  [UserRoles.ADMIN]: "You'll be able to change everything, the settings too.",
};

const shortDate = (date: Date) => ({
  date: new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date),
  time: date.toISOString().slice(11, 16),
});

/** Every email the app sends. None of them ever holds a password. */
export const MESSAGES = {
  account: ({
    config,
    href,
    username,
    role,
    invitedBy,
  }: Link & {
    username: string;
    role: UserRoles;
    invitedBy?: string;
  }): Message => ({
    subject: t("You're invited to {site}", {
      values: { site: siteName(config) },
    }),
    heading: invitedBy
      ? t("{name} invited you", { values: { name: invitedBy } })
      : t("You're invited"),
    lines: [
      t(
        JOINS_AS[role] ??
          "You can look around once someone who manages users approves you.",
      ),
      t("Your username is {username}. Choose your own password to start.", {
        values: { username },
      }),
    ],
    button: { label: t("Accept the invitation"), href },
    note: t(
      "The link works for 7 days. If you weren't expecting this, you can ignore it.",
    ),
  }),

  verify: ({ href }: Link): Message => ({
    subject: t("Confirm your email"),
    heading: t("Confirm your email"),
    lines: [t("One click and you can finish your account.")],
    button: { label: t("Confirm and continue"), href },
    note: t("If you didn't ask for this, ignore it and nothing happens."),
  }),

  otp: ({
    passcode,
    expire,
  }: Site & { passcode: string; expire: number }): Message => ({
    // In the subject too, so it can be read from a phone's notification.
    subject: t("{code} is your sign-in code", { values: { code: passcode } }),
    heading: t("Your sign-in code"),
    code: passcode,
    note: t(
      "It works for {minutes} minutes. Didn't try to sign in? Someone may know your password, so change it.",
      { values: { minutes: expire } },
    ),
  }),

  password: ({ href }: Link): Message => ({
    subject: t("Choose a new password"),
    heading: t("Choose a new password"),
    lines: [t("Someone asked to reset the password for this account.")],
    button: { label: t("Choose a new password"), href },
    note: t(
      "The link works once, for 15 minutes. If it wasn't you, ignore this and your password stays the same.",
    ),
  }),

  changed: ({ href, at }: Link & { at: Date }): Message => ({
    subject: t("Your password was changed"),
    heading: t("Your password was changed"),
    lines: [
      t("This was done on {date} at {time} UTC.", { values: shortDate(at) }),
      t("If it was you, there is nothing to do."),
    ],
    button: { label: t("It wasn't me"), href },
    note: t(
      "That link signs everyone out and starts a reset. It works for 7 days.",
    ),
  }),

  /** Nothing sends this one yet. */
  problem: ({
    href,
    device,
    problem,
    online,
    facts,
    advice,
  }: Link & {
    device: string;
    problem: string;
    online: boolean;
    facts: [name: string, value: string][];
    advice?: string;
  }): Message => ({
    subject: `${device}: ${problem}`,
    heading: `${device}: ${problem}`,
    lines: [
      online
        ? t("It is still online and sending.")
        : t("It has stopped sending."),
    ],
    facts,
    advice,
    button: { label: t("Open the device"), href },
    note: t("You get this because you manage devices."),
  }),
};

export type MessageName = keyof typeof MESSAGES;
export type MessageData = {
  [Name in MessageName]: Parameters<(typeof MESSAGES)[Name]>[0];
};
