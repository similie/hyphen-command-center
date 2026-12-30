import type {
  FlowDocument,
  FlowLive,
  FlowStep,
  FlowTrial,
  FlowWire,
} from "$lib/api/ellipsies/types";
import { t } from "$lib/i18n";
import { START, stepOf } from "./drawing";
import { outWords, problemWords, timeWords } from "./words";

/** What a card says about a step while somebody tries a flow or watches it. */
export type CardState = {
  words: string;
  tone: "plain" | "good" | "warn" | "bad";
  /** Nothing came here. */
  dim?: boolean;
};

/** As the API names a wire: "check:yes>send". */
const nameOfWire = ({ from, out, to }: FlowWire) => `${from}${out ? `:${out}` : ""}>${to}`;
/** How many messages went along a wire. */
export const wentAlong = (wires: Record<string, number> | undefined, wire: FlowWire) =>
  wires?.[nameOfWire(wire)] ?? 0;
export const cameTo = (
  { wires }: FlowDocument,
  counts: Record<string, number> | undefined,
  id: string,
) => wires.filter(({ to }) => to === id).reduce((sum, wire) => sum + wentAlong(counts, wire), 0);

export const messageWords = (count: number) =>
  t("{count, plural, one {# message} other {# messages}}", { values: { count } });

/** Whether a step writes something down for people who look. */
export const writes = ({ kind, settings }: FlowStep) =>
  kind === "log" || (kind === "code" && /\bconsole\s*\./.test(String(settings.code ?? "")));

/** Why nothing goes on from a step that did its work. */
const stopWords = ({ kind }: FlowStep) =>
  kind === "changed"
    ? t("The same as before, so it stops here")
    : kind === "each"
      ? t("The list is empty")
      : t("Stops here");

export const trialState = (
  drawing: FlowDocument,
  { steps, taken }: FlowTrial,
  id: string,
): CardState | undefined => {
  if (id === START)
    return taken
      ? { words: t("The message comes in"), tone: "good" }
      : { words: t("This flow doesn't get such a message"), tone: "warn" };
  const step = stepOf(drawing, id);
  const visits = steps[id]?.visits ?? [];
  if (!step || !visits.length) return { words: "", tone: "plain", dim: true };
  const all = visits.flatMap(({ problems }) => problems);
  const problem = all.find(({ warning }) => !warning);
  if (problem) return { words: problemWords(problem), tone: "bad" };
  if (visits.some(({ asks, answer, went }) => (asks && !went?.length) || answer?.from === "nobody"))
    return { words: t("Needs an answer to go on"), tone: "warn" };
  if (all.length) return { words: problemWords(all[0]), tone: "warn" };
  const { count } = steps[id];
  const many = count > 1 ? messageWords(count) : "";
  if (step.kind === "send")
    return { words: [t("Would be sent"), many].filter(Boolean).join(" · "), tone: "good" };
  if (step.kind === "log")
    return { words: [t("In the log"), many].filter(Boolean).join(" · "), tone: "good" };
  const waits = visits.find((visit) => visit.waits)?.waits;
  if (waits) {
    const values = { time: timeWords(waits.seconds) };
    const words = waits.kind === "pace" ? t("One in {time}", { values }) : t("Would wait for {time}", { values });
    return { words: [words, many].filter(Boolean).join(" · "), tone: "good" };
  }
  const went = visits.flatMap((visit) => visit.went ?? []);
  if (!went.length)
    return visits.every(({ came }) => !came)
      ? { words: many, tone: "plain" }
      : { words: stopWords(step), tone: "plain" };
  const ways = [...new Set(went.map(({ out }) => outWords(step, out ?? "")))].filter(Boolean);
  if (step.kind === "each") return { words: messageWords(went.length), tone: "good" };
  return { words: [ways.join(", ") || t("Goes on"), many].filter(Boolean).join(" · "), tone: "good" };
};

const NOTHING = { sent: 0, failed: 0, trying: 0, held: 0 };
export const liveState = (
  drawing: FlowDocument,
  { steps, wires, came }: FlowLive,
  id: string,
): CardState | undefined => {
  if (id === START) return { words: messageWords(came), tone: "plain" };
  const step = stepOf(drawing, id);
  if (!step) return undefined;
  const { sent, failed, trying, held } = steps[id] ?? NOTHING;
  const count = (words: string, many: number) => t(words, { values: { count: many } });
  if (failed)
    return {
      words: step.kind === "send"
        ? count("{count, plural, one {# not delivered} other {# not delivered}}", failed)
        : count("{count, plural, one {# stopped here} other {# stopped here}}", failed),
      tone: "bad",
    };
  if (trying)
    return { words: count("{count, plural, one {# is tried again} other {# are tried again}}", trying), tone: "warn" };
  if (held) return { words: count("{count, plural, one {# waits now} other {# wait now}}", held), tone: "plain" };
  if (step.kind === "send")
    return sent
      ? { words: count("{count, plural, one {# sent} other {# sent}}", sent), tone: "good" }
      : { words: t("Nothing sent"), tone: "plain", dim: true };
  const through = cameTo(drawing, wires, id);
  return { words: messageWords(through), tone: "plain", dim: !through };
};
