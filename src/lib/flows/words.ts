import type {
  FlowAnswer,
  FlowDocument,
  FlowLogLine,
  FlowProblem,
  FlowStep,
  IConnection,
  IHighlight,
  Service,
} from "$lib/api/ellipsies/types";
import { t } from "$lib/i18n";
import { scopeWords } from "$lib/words";
import { START } from "./drawing";
import { ALONE, KINDS, QUESTIONS } from "./kinds";
import { inUnit, referenceIn } from "./values";

type Settings = Record<string, any>;
/** What a drawing points at by id. */
export type Around = {
  connections: IConnection[];
  services: Service[];
  highlights: IHighlight[];
  /** Where messages of devices can come from. */
  places: Record<PlaceKind, { id?: unknown; name: string }[]>;
};
export type PlaceKind = Exclude<FlowDocument["start"]["from"]["kind"], "everything" | "connection">;
const rows = (value: unknown): Settings[] =>
  Array.isArray(value) ? value.filter((one) => one && typeof one === "object") : [];

/** "payload.t" for a value from the message, and the name of a highlight. */
export const valueWords = (value: unknown, { highlights }: Pick<Around, "highlights">): string => {
  const asked = referenceIn(value);
  if (!asked)
    return typeof value === "object" && value
      ? JSON.stringify(value)
      : String(value ?? "");
  if (asked === "message") return t("The whole message");
  if (asked.startsWith("message.")) return asked.slice("message.".length);
  if (asked.startsWith("highlight."))
    return (
      highlights.find(({ id }) => id === asked.slice("highlight.".length))
        ?.name ?? t("A highlight that was deleted")
    );
  const known: Record<string, string> = {
    "device.name": t("Name of the device"),
    "device.identity": t("Identity of the device"),
    "device.site.name": t("Name of its site"),
    "device.profile.name": t("Name of its profile"),
    "received.topic": t("Topic"),
    "received.at": t("When it came in"),
  };
  return known[asked] ?? asked.replace(/^found\./, "");
};
export const timeWords = (seconds: unknown) => {
  const { count, unit } = inUnit(seconds);
  if (count === null) return "";
  return {
    seconds: t("{count, plural, one {# second} other {# seconds}}", { values: { count } }),
    minutes: t("{count, plural, one {# minute} other {# minutes}}", { values: { count } }),
    hours: t("{count, plural, one {# hour} other {# hours}}", { values: { count } }),
  }[unit];
};
export const testWords = (test: Settings | undefined, around: Around) => {
  if (!test?.value || !QUESTIONS[test.is]) return "";
  const parts = [valueWords(test.value, around), t(QUESTIONS[test.is])];
  if (!ALONE.includes(test.is)) {
    const than = Array.isArray(test.than) ? test.than.join(", ") : test.than;
    parts.push(valueWords(than, around) || "…");
  }
  return parts.join(" ");
};

/** Where the messages of a flow come from, and which ones. */
export const startWords = (
  { start: { from, topics } }: FlowDocument,
  { places, connections }: Pick<Around, "places" | "connections">,
) => {
  const words = () => {
    if (from.kind === "everything") return t("All devices");
    if (!from.id) return "";
    if (from.kind === "connection") {
      const name = connections.find(({ id }) => id === from.id)?.name;
      return name ? t("What {name} answers", { values: { name } }) : t("A connection that was deleted");
    }
    const name = places[from.kind].find(({ id }) => id === from.id)?.name;
    if (from.kind !== "profile") return scopeWords({ on: from.kind, name });
    return name
      ? t("Devices of {name}", { values: { name } })
      : t("A profile that was deleted");
  };
  const which = from.kind === "connection" ? "" : topics.length > 1
    ? t("{count} topics", { values: { count: topics.length } })
    : (topics[0] ?? t("every reading"));
  return [words(), which].filter(Boolean).join(" · ");
};

export const titleOf = ({ kind, title }: FlowStep) => title || t(KINDS[kind].title);
/** One line under the name of a step: what it does with a message. */
export const summaryOf = ({ kind, settings: all }: FlowStep, around: Around): string => {
  const settings = all as Settings;
  const count = (list: unknown) => rows(list).length;
  switch (kind) {
    case "fields": {
      const names = rows(settings.rename).filter(({ to }) => to).map(({ to }) => to);
      if (!names.length) return "";
      return names.length > 2
        ? t("{count} fields", { values: { count: names.length } })
        : names.join(", ");
    }
    case "set":
      return rows(settings.set).filter(({ field }) => field).map(({ field }) => field)
        .concat((settings.remove ?? []).map((field: string) => t("without {field}", { values: { field } })))
        .join(", ");
    case "decode":
      return [settings.field, settings.as].filter(Boolean).join(" · ");
    case "code":
      return String(settings.code ?? "").trim().split("\n")[0];
    case "condition": {
      const first = testWords(rows(settings.tests)[0], around);
      const more = count(settings.tests) - 1;
      return more > 0 && first ? t("{first} and {more} more", { values: { first, more } }) : first;
    }
    case "paths":
      return settings.take === "every" ? t("Every path that fits") : t("The first path that fits");
    case "each":
      return settings.list ? valueWords(settings.list, around) : "";
    case "changed":
      return rows((settings.values ?? []).map((value: unknown) => ({ value })))
        .map(({ value }) => valueWords(value, around)).join(", ") || t("The whole message");
    case "wait":
      return timeWords(settings.seconds);
    case "pace":
      return t("One in {time}", { values: { time: timeWords(settings.seconds) } });
    case "collect":
      return settings.count
        ? t("{count} messages, or after {time}", { values: { count: settings.count, time: timeWords(settings.seconds) } })
        : t("For {time}", { values: { time: timeWords(settings.seconds) } });
    case "log":
      return settings.value ? valueWords(settings.value, around) : t("The whole message");
    case "remember":
      return settings.value ? valueWords(settings.value, around) : "";
    case "ask":
    case "send": {
      const connection = around.connections.find(({ id }) => id === settings.connection);
      if (!connection) return "";
      const service = around.services.find(({ name }) => name === connection.service);
      const title = service?.actions.find(({ name }) => name === settings.action)?.title;
      return title && service!.actions.length > 1 ? `${connection.name} · ${t(title)}` : connection.name;
    }
  }
};
/** The name of a way out, or nothing for the usual one. */
export const outWords = (step: FlowStep | undefined, out: string) => {
  if (!out) return step?.kind === "ask" || step?.kind === "send" ? t("Answer") : "";
  if (step?.kind === "condition") return out === "yes" ? t("Yes") : t("No");
  if (step?.kind === "ask") return t("No answer");
  if (out === "other") return t("Otherwise");
  const paths = rows((step?.settings as Settings)?.paths);
  const at = paths.findIndex(({ id }) => id === out);
  return paths[at]?.title || t("Path {number}", { values: { number: at + 1 } });
};
export const nameOf = (drawing: FlowDocument, id: string) => {
  const step = drawing.steps.find((one) => one.id === id);
  if (step && id !== START) return titleOf(step);
  return drawing.start.from.kind === "connection" ? t("Answer") : t("Device message");
};

// ---------- what another system said
export const readAnswer = ({ text = "" }: Pick<FlowAnswer, "text">): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};
/** One line about an answer. An empty list often means that nothing was done. */
export const answerWords = (one: Pick<FlowAnswer, "text" | "reason">) => {
  if (one.reason) return one.reason;
  const answer = readAnswer(one);
  if (Array.isArray(answer) && !answer.length) return t("An empty list");
  if (answer === "" || answer === null) return t("Nothing in it");
  return typeof answer === "string" ? answer : JSON.stringify(answer);
};
/** One line of the log, on one line. */
export const logWords = ({ text, cut }: Pick<FlowLogLine, "text" | "cut">) => {
  if (!text) return t("This value wasn't there");
  if (cut) return `${text}…`;
  const value = readAnswer({ text });
  return typeof value === "string" ? value : JSON.stringify(value);
};
/** "340 ms", or "5.2 s". */
export const tookWords = (ms: number, locale?: string) =>
  new Intl.NumberFormat(locale, {
    style: "unit",
    unit: ms < 1000 ? "millisecond" : "second",
    maximumFractionDigits: ms < 1000 ? 0 : 1,
  }).format(ms < 1000 ? ms : ms / 1000);

/** By the codes of the API: src/services/flows/problem.ts */
const PROBLEMS: Record<string, string> = {
  no_steps: "Add a step. Nothing happens with a message yet.",
  sends_nothing: "This flow doesn't send anything.",
  no_start: "Choose where the messages come from",
  topic_form: "\"{topic}\" isn't a topic. + stands for one part, and # for the rest, at the end.",
  wire_end: "This wire has no step at one of its ends",
  wire_out: "A wire leaves from a way out that is gone",
  wire_twice: "Two wires connect the same steps",
  circle: "This goes back to an earlier step, so a message would never get out",
  not_reached: "No message comes here. Connect it to a step before it.",
  goes_nowhere: "What this step does isn't used. Connect it to a next step.",
  missing: "{what} is missing",
  wrong: "{what} isn't right",
  no_path: "\"{reference}\" isn't a place in a message",
  not_there: "\"{reference}\" isn't known here. The step that finds it has to come before this one.",
  not_always_there: "\"{reference}\" is only known when the message came through the step that finds it",
  no_highlight: "The highlight that this step uses is gone. Choose another.",
  no_connection: "Choose a connection",
  goes_round: "What it answers comes back into this flow, so this would never end",
  no_action: "Choose what to do with this connection",
  same_name: "Several fields become \"{name}\". The last one in the message wins, and the others are lost.",
  shared_name: "Several fields can become \"{name}\". When a message has more than one of them, only the last one is kept.",
  topic_devices: "Devices listen to \"{topic}\". A flow can't send commands.",
  topic_ours: "Hyphen listens to \"{topic}\" itself, so this message would come back",
  no_value: "\"{reference}\" is empty in this message, and it is needed here",
  not_text: "\"{field}\" isn't text, so there is nothing to decode",
  not_decoded: "\"{field}\" can't be decoded: {reason}",
  not_object: "\"{field}\" can't be set, because the part before it holds a value",
  no_fields: "There are no fields in \"{field}\"",
  not_list: "This isn't a list",
  too_many: "This makes more than {most} messages out of one",
  nothing_back: "The code gave nothing back. Return the message, or null to stop here.",
  too_long: "The code took longer than {seconds} seconds",
  too_big: "The result is too big",
  behind: "More comes in than may go out, and the line is a day long",
  gone: "The connection is gone",
};
export const problemWords = ({ code, values, text }: FlowProblem) => {
  if (code === "code")
    return values.line
      ? t("Line {line}: {reason}", { values: { line: String(values.line), reason: values.reason } })
      : String(values.reason);
  const words = PROBLEMS[code];
  if (!words) return text;
  const what = typeof values.what === "string" ? t(values.what) : values.what;
  return t(words, { values: { ...values, what } });
};
