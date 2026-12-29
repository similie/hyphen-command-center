import { t } from "$lib/i18n";
import { UserRoles, type SiteConfig } from "$lib/types";
import { problemsMessage } from "./problems";

/** One email. All of it is plain text; render.ts makes it safe to show. */
export type Message = {
  subject: string;
  heading: string;
  lines?: string[];
  /** Shown large, to read or copy at a glance. */
  code?: string;
  facts?: [name: string, value: string][];
  /** Lists with a name of their own, such as one for each site. */
  groups?: {
    title: string;
    about?: string;
    facts: [name: string, value: string][];
    more?: string;
  }[];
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

const joinsAs = (role: UserRoles) => {
  const line = JOINS_AS[role];
  return line ? [t(line)] : [];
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
    role,
    invitedBy,
  }: Link & {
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
      ...joinsAs(role),
      t("Choose your own username and password to start."),
    ],
    button: { label: t("Accept the invitation"), href },
    note: t(
      "The link works for 7 days. If you weren't expecting this, you can ignore it.",
    ),
  }),

  approved: ({
    config,
    href,
    role,
  }: Link & { role: UserRoles }): Message => ({
    subject: t("You can sign in to {site}", {
      values: { site: siteName(config) },
    }),
    heading: t("You can sign in now"),
    lines: [
      t("Someone who manages users let you in."),
      ...joinsAs(role),
    ],
    button: { label: t("Sign in"), href },
    note: t(
      "Use the username and password you chose when you made your account.",
    ),
  }),

  verify: ({ href }: Link): Message => ({
    subject: t("Confirm your email"),
    heading: t("Confirm your email"),
    lines: [t("One click and you can finish your account.")],
    button: { label: t("Confirm and continue"), href },
    note: t("If you didn't ask for this, ignore it and nothing happens."),
  }),

  /** The page doesn't say it, so only the owner of the address knows. */
  exists: ({ href }: Link): Message => ({
    subject: t("You have an account already"),
    heading: t("You have an account already"),
    lines: [
      t("Someone asked for a new account with this address."),
      t(
        "Sign in with the one you have, or choose a new password there if you forgot it.",
      ),
    ],
    button: { label: t("Sign in"), href },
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

  /** To the address someone had. It may be somebody else's by now. */
  moved: ({ config, by, at }: Site & { by: string; at: Date }): Message => ({
    subject: t("Your email address was changed"),
    heading: t("Your email address was changed"),
    lines: [
      t("{name} changed it on {date} at {time} UTC.", {
        values: { name: by, ...shortDate(at) },
      }),
      t("Emails from {site} go to another address from now on.", {
        values: { site: siteName(config) },
      }),
    ],
    note: t("Didn't expect this? Tell someone who manages users there."),
  }),

  /** What someone needs to sign in, when that is different now. */
  details: ({
    href,
    by,
    email,
    username,
  }: Link & { by: string; email?: string; username?: string }): Message => ({
    subject: t("Your account was changed"),
    heading: t("Your account was changed"),
    lines: [
      ...(email
        ? [
            t(
              "{name} changed your email address to this one. Sign-in codes and reset links come here from now on.",
              { values: { name: by } },
            ),
          ]
        : []),
      ...(username
        ? [
            t("Your username is {username} now.", { values: { username } }),
          ]
        : []),
      t("Your password is still the same."),
    ],
    button: { label: t("Sign in"), href },
    note: t("Didn't expect this? Tell someone who manages users there."),
  }),

  problems: problemsMessage,
};

export type MessageName = keyof typeof MESSAGES;
export type MessageData = {
  [Name in MessageName]: Parameters<(typeof MESSAGES)[Name]>[0];
};
