import type { AgentRight } from "./types";

/** What an agent may do with devices, the least first. Each one also has what is before it. */
export const RIGHTS: { value: AgentRight; label: string; about: string; short: string }[] = [
  {
    value: "look",
    label: "Only look",
    about: "It reads what Hyphen knows, and can ask a device for a variable. It changes nothing.",
    short: "Only looks",
  },
  {
    value: "safe",
    label: "Run safe functions",
    about: "Also the functions that somebody marked as safe for agents, under Functions.",
    short: "Runs safe functions",
  },
  {
    value: "all",
    label: "Run every function",
    about:
      "Also those that need approval, such as a restart. Hyphen tells the agent to ask a person first, but the program it runs in decides whether it does.",
    short: "Runs every function",
  },
];

/** How long an agent can come in, in days. The first one is chosen until somebody changes it. */
export const KEY_LASTS: { days: number | null; label: string }[] = [
  { days: 365, label: "1 year" },
  { days: 90, label: "90 days" },
  { days: 30, label: "30 days" },
  { days: null, label: "Until I end it" },
];
export const LONGEST_NAME = 80;
export const MOST_SITES = 200;
/** Of one person. */
export const MOST_AGENTS = 20;
export const MOST_PROGRAMS = 20;
/** That one program can be sent back to. */
export const MOST_ADDRESSES = 10;
