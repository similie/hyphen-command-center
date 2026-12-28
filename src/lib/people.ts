import type { ListedPerson, PeopleList } from "./types/models/user";

/** The lists on the Users page, in words. */
export const LISTS: { list: PeopleList; title: string }[] = [
  { list: "waiting", title: "Waiting for you" },
  { list: "people", title: "People" },
  { list: "invited", title: "Invited" },
  { list: "blocked", title: "Blocked" },
];

type Said = { text: string; values?: Record<string, string | number> };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export const MESSAGE_FOR_ENDED = "The link ran out";

/** How long the link in an invitation still works. */
export const linkLasts = (until: string | Date, now: number): Said => {
  const left = +new Date(until) - now;
  if (left <= 0) return { text: MESSAGE_FOR_ENDED };
  return left >= DAY
    ? {
        text: "Link works for {count, plural, one {# more day} other {# more days}}",
        // One that was sent just now has all its days left.
        values: { count: Math.floor((left + HOUR) / DAY) },
      }
    : {
        text: "Link works for {count, plural, one {# more hour} other {# more hours}}",
        values: { count: Math.max(1, Math.floor(left / HOUR)) },
      };
};

/** Someone who was here this lately is here now. It is written every 5 minutes. */
const HERE = 10 * 60_000;

/** What the last column says. `ago` is how the page writes a moment. */
export const whenSaid = (
  list: PeopleList,
  { at, started }: Pick<ListedPerson, "at" | "started">,
  now: number,
  ago: (at: string) => string,
): Said => {
  if (list === "people" && started === false)
    return { text: "Hasn't chosen a password yet" };
  if (!at) return { text: "Not seen yet" };
  if (list === "people")
    return now - +new Date(at) < HERE
      ? { text: "Now" }
      : { text: "{ago}", values: { ago: ago(at) } };
  return {
    text: { waiting: "Asked {ago}", invited: "Sent {ago}", blocked: "Since {ago}" }[
      list
    ],
    values: { ago: ago(at) },
  };
};
