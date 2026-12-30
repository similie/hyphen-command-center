import type { FlowStepKind } from "$lib/api/ellipsies/types";
import { usualPlaces, type Sample } from "./values.ts";

type Settings = Record<string, any>;
export type StepKind = {
  kind: FlowStepKind;
  /** Both are keys for the translation. */
  title: string;
  about: string;
  /** What a new one starts with. */
  settings?: (samples: Sample[]) => Settings;
};

/** The steps there are, as people see them. */
export const GROUPS: { title: string; kinds: StepKind[] }[] = [
  {
    title: "Send",
    kinds: [
      {
        kind: "send",
        title: "Send",
        about: "To another system, through a connection",
      },
    ],
  },
  {
    title: "Change data",
    kinds: [
      {
        kind: "fields",
        title: "Rename fields",
        about: "Other names, and only the fields you want",
        settings: (samples) => ({ in: usualPlaces(samples), rename: [] }),
      },
      {
        kind: "set",
        title: "Set values",
        about: "Add values, or take fields out",
        settings: () => ({ set: [{ field: "", value: "" }] }),
      },
      {
        kind: "decode",
        title: "Decode",
        about: "Read JSON, base64 or hex inside a message",
        settings: () => ({ as: "json" }),
      },
      {
        kind: "code",
        title: "Code",
        about: "Change the message with JavaScript",
        settings: () => ({ code: "return message;" }),
      },
    ],
  },
  {
    title: "Direct it",
    kinds: [
      {
        kind: "condition",
        title: "Condition",
        about: "Yes or no, by what is in the message",
        settings: () => ({ match: "all", tests: [{ value: "", is: "equal" }] }),
      },
      {
        kind: "paths",
        title: "Several paths",
        about: "A way out for each case",
        settings: () => ({
          take: "first",
          paths: [
            { id: "path-1", match: "all", tests: [{ value: "", is: "equal" }] },
          ],
        }),
      },
      {
        kind: "each",
        title: "For each",
        about: "One message for each item of a list",
      },
      {
        kind: "changed",
        title: "Only when changed",
        about: "Leaves out what is the same as last time",
      },
      {
        kind: "wait",
        title: "Wait",
        about: "Goes on after some time",
        settings: () => ({ seconds: 60 }),
      },
      {
        kind: "pace",
        title: "Pace",
        about: "Not more than one in some time",
        settings: () => ({ seconds: 60, per: "device", others: "wait" }),
      },
      {
        kind: "collect",
        title: "Collect",
        about: "Several messages become one",
        settings: () => ({ seconds: 3600, per: "device" }),
      },
    ],
  },
  {
    title: "Look up",
    kinds: [
      {
        kind: "ask",
        title: "Ask a system",
        about: "The next steps can use its answer",
        settings: () => ({ as: "answer" }),
      },
      {
        kind: "remember",
        title: "Remember",
        about: "Keep a value, and use the last one",
        settings: () => ({ as: "last" }),
      },
    ],
  },
  {
    title: "Debug",
    kinds: [
      {
        kind: "log",
        title: "Log",
        about: "See what comes through here",
      },
    ],
  },
];
export const KINDS = Object.fromEntries(
  GROUPS.flatMap(({ kinds }) => kinds).map((one) => [one.kind, one]),
) as Record<FlowStepKind, StepKind>;

/** The questions of a condition. The last two look at one value only. */
export const QUESTIONS: Record<string, string> = {
  equal: "is",
  not_equal: "is not",
  above: "is above",
  at_least: "is at least",
  below: "is below",
  at_most: "is at most",
  one_of: "is one of",
  contains: "contains",
  starts_with: "starts with",
  there: "is there",
  missing: "is missing",
};
export const ALONE = ["there", "missing"];
