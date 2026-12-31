import type { AppRight } from "./types";

/** What an app may do, the least first. */
export const APP_RIGHTS: { value: AppRight; label: string; about: string; short: string }[] = [
  {
    value: "read",
    label: "Only read",
    about: "It can also ask a device for a variable. It changes nothing.",
    short: "Only reads",
  },
  {
    value: "run",
    label: "Also run functions",
    about:
      "It can switch things in the field at any hour, and it asks nobody first. Functions that are not for agents stay closed for it too.",
    short: "Reads, and runs functions",
  },
];
/** On one install. */
export const MOST_APPS = 100;
/** Where they come in, after the address of Command Center. The API has the same version. */
export const APPS_PATH = "/api/apps/v1";
