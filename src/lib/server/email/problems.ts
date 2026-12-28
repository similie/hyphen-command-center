import { t } from "$lib/i18n";
import type { IDeviceProblem } from "$lib/api/ellipsies/types";
import { said, SHORT, tipsFor, TITLES } from "$lib/problems";
import { offsetIn, timeIn } from "$lib/time-zones";
import type { SiteConfig } from "$lib/types";
import type { Message } from "./messages";

/** A problem as the API puts it in the queue. */
export type EmailedProblem = Pick<
  IDeviceProblem,
  "id" | "kind" | "sensor" | "detail" | "startedAt"
> & {
  device: { id: string; name: string };
  site: { id: string; name: string; timezone: string } | null;
};
export type ProblemsEmail = {
  /** When the API sent it, in milliseconds. */
  at: number;
  problems: EmailedProblem[];
  /** Every device went silent at the same moment. */
  together?: { since: string; connected: boolean } | null;
};

/** Fewer than this can go silent at the same moment by chance. */
const SEVERAL = 3;
const SAME_MOMENT = 30 * 60_000;
/** The rest is on the page. */
const PER_SITE = 20;
const SITES = 15;
const LANGUAGE = "en-GB";
const LONG_AGO = 20 * 60 * 60_000;

const numberOfDevices = (problems: EmailedProblem[]) =>
  new Set(problems.map(({ device }) => device.id)).size;
const zoneOf = ({ site }: EmailedProblem) => site?.timezone || "UTC";
const isSilent = ({ kind }: EmailedProblem) => kind === "offline";

/** Then it is seldom the devices themselves. */
const stoppedTogether = (silent: EmailedProblem[]) => {
  const times = silent.map(({ startedAt }) => +new Date(startedAt));
  return (
    silent.length >= SEVERAL &&
    Math.max(...times) - Math.min(...times) <= SAME_MOMENT
  );
};

/** The time where the device is. With the day, if that isn't clear. */
const when = (startedAt: string, zone: string, at: number) => {
  const then = +new Date(startedAt);
  const time = timeIn(zone, then, LANGUAGE);
  if (at - then < LONG_AGO) return time;
  const day = new Intl.DateTimeFormat(LANGUAGE, {
    timeZone: zone,
    day: "numeric",
    month: "short",
  }).format(then);
  return `${day}, ${time}`;
};

const inWords = (problem: EmailedProblem, at: number) => {
  const { text, values } = said(problem, at, LANGUAGE);
  return t(text, { values });
};

/** One line of a list: what is wrong, and for a silent device since when. */
const lineFor = (problem: EmailedProblem, at: number): [string, string] => {
  const { kind, device, startedAt } = problem;
  return [
    device.name,
    isSilent(problem)
      ? t("Offline since {time}", {
          values: { time: when(startedAt, zoneOf(problem), at) },
        })
      : `${t(TITLES[kind])}, ${inWords(problem, at)}`,
  ];
};

const groupsOf = (problems: EmailedProblem[], at: number) => {
  const sites = Map.groupBy(problems, ({ site }) => site?.id ?? "");
  return [...sites.values()].slice(0, SITES).map((here) => {
    const [{ site }] = here;
    const silent = here.filter(isSilent);
    const zone = zoneOf(here[0]);
    const name = site?.name ?? t("Without a site");
    const more = here.length - PER_SITE;
    return {
      title: silent.length
        ? t("{site}, times in {zone}", {
            values: { site: name, zone: offsetIn(zone, at) },
          })
        : name,
      about:
        site && stoppedTogether(silent)
          ? t(
              "They went silent at about the same time, so it is probably the network or the power there, not the devices.",
            )
          : undefined,
      facts: here.slice(0, PER_SITE).map((one) => lineFor(one, at)),
      more: more > 0 ? t("and {count} more", { values: { count: more } }) : undefined,
    };
  });
};

const subjectOf = (problems: EmailedProblem[]) => {
  const [first] = problems;
  const name = first.device.name;
  if (problems.length === 1) return `${name}: ${t(SHORT[first.kind])}`;
  const count = numberOfDevices(problems);
  if (count === 1) return t("{name} needs a look", { values: { name } });
  const what = problems.every(isSilent)
    ? t("{count, number} devices are offline", { values: { count } })
    : t("{count, number} devices need a look", { values: { count } });
  const oneSite = problems.every(({ site }) => site && site.id === first.site?.id);
  return oneSite ? `${first.site!.name}: ${what}` : what;
};

const aboutOne = (problem: EmailedProblem, at: number): Partial<Message> => {
  const { kind, detail, startedAt, site } = problem;
  const zone = zoneOf(problem);
  const time = `${when(startedAt, zone, at)} ${offsetIn(zone, at)}`;
  const facts: [string, string][] = isSilent(problem)
    ? [[t("Last heard"), time]]
    : [
        [t(TITLES[kind]), inWords(problem, at)],
        [t("Since"), time],
      ];
  if (isSilent(problem) && detail.battery !== undefined) {
    const { battery: value, batteryUnit: unit } = detail;
    const last = { ...problem, kind: "battery" as const, detail: { value, unit } };
    facts.push([t("Battery then"), inWords(last, at)]);
  }
  if (site) facts.push([t("Site"), site.name]);
  return {
    lines: [
      isSilent(problem)
        ? t("It has stopped sending.")
        : t("It is still online and sending."),
    ],
    facts,
    advice: t(tipsFor(kind)[0]),
  };
};

const aboutAll = (
  silent: EmailedProblem[],
  { since, connected }: NonNullable<ProblemsEmail["together"]>,
  at: number,
) => {
  const values = {
    count: numberOfDevices(silent),
    time: when(since, "UTC", at),
  };
  return [
    t(
      "{count, plural, one {# device} other {# devices}} went silent at about the same time. The last message came at {time} UTC.",
      { values },
    ),
    connected
      ? t(
          "That is probably the message broker or its connection, not the devices. Check that it runs and that it accepts devices.",
        )
      : t(
          "Hyphen has no connection to the message broker, so it can't hear any device. The devices may be fine.",
        ),
  ];
};

/** Everything that started within ten minutes, in one email. */
export const problemsMessage = ({
  config,
  at,
  problems,
  together,
}: ProblemsEmail & { config: SiteConfig }): Message => {
  const page = new URL("/events", config.applicationURL).href;
  const note = t(
    "You get this because you look after devices. Which problems are emailed is set under Events. You can turn these emails off in your profile.",
  );
  const button = { label: t("See the problems"), href: page };
  if (together) {
    const silent = problems.filter(isSilent);
    const others = problems.filter((problem) => !isSilent(problem));
    const subject = t("No device is reporting");
    return {
      subject,
      heading: subject,
      lines: aboutAll(silent, together, at),
      groups: groupsOf(others, at),
      button,
      note,
    };
  }
  const subject = subjectOf(problems);
  if (problems.length === 1) {
    const [one] = problems;
    return {
      subject,
      heading: subject,
      ...aboutOne(one, at),
      button: {
        label: t("See what to try"),
        href: `${page}?problem=${encodeURIComponent(one.id)}`,
      },
      note,
    };
  }
  return { subject, heading: subject, groups: groupsOf(problems, at), button, note };
};
