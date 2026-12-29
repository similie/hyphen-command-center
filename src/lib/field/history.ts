import type { DeviceConfigActionType, ICommandDescription } from "$lib/api/ellipsies/types";
import { inWords } from "../commands.ts";
import type { Words } from "./check.ts";
import { nameInWords } from "./functions.ts";
import type { Visit, VisitCall, VisitOffset } from "./visit.ts";

export type Change = {
  what: string;
  text: Words;
  /** Someone may still have to do something about it. */
  isOpen: boolean;
};
type Describe = (
  type: DeviceConfigActionType,
  name: string,
) => Pick<ICommandDescription, "input"> | undefined;

const offset = (change: VisitOffset): Change => {
  const { label, unit, from, to, read, saved, now } = change;
  const say = (value: number) => [value, unit].filter((one) => one !== undefined).join(" ");
  const values = { to: say(to) };
  if (saved === false) {
    const text =
      now === undefined
        ? {
            id: "Not saved. The device or the highlight changed meanwhile. It would have been {to}.",
            values,
          }
        : {
            id: "Not saved, because someone changed it meanwhile. It is {now} now, and would have been {to}.",
            values: { now: say(now), ...values },
          };
    return { what: label, text, isOpen: true };
  }
  const text: Words =
    read === undefined || from === null
      ? { id: "Set to {to}", values: read === undefined ? values : { to: say(read) } }
      : {
          id: "Set to {read}. Added to the reading: {to}, before {from}.",
          values: { read: say(read), from: say(from), ...values },
        };
  return { what: label, text, isOpen: false };
};

const call = (change: VisitCall, describe: Describe): Change => {
  const about = describe("Function" as DeviceConfigActionType, change.name);
  const value = inWords(about?.input, change.value);
  const { answer } = change;
  const what = nameInWords(change.name);
  if (answer === null) {
    const text: Words = value
      ? { id: "{value}, without an answer", values: { value } }
      : { id: "Without an answer" };
    return { what, text, isOpen: true };
  }
  const text: Words = value
    ? { id: "{value}, and the device answered {answer}", values: { value, answer } }
    : { id: "The device answered {answer}", values: { answer } };
  return { what, text, isOpen: false };
};

/** What somebody changed during a visit, as a list to read. */
export const changesIn = (
  { changes }: Pick<Visit, "changes">,
  describe: Describe,
): Change[] =>
  changes.map((one) =>
    one.kind === "offset" ? offset(one) : call(one, describe),
  );

/** How the device was left. Unknown when the link ended before it said anything. */
export const verdictOf = ({ checks }: Pick<Visit, "checks">) => {
  if (checks.ready) return "ready";
  return Object.keys(checks.status).length ? "attention" : "unknown";
};
