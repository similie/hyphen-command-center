/** How long the key of an agent can work, in days. The first one is chosen until somebody changes it. */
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
