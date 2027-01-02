import type { Reported } from "./flashing.ts";

/** Something that a device said about an update over the air, and when. */
export type Heard = { at: number; said: Reported };

export type Update = {
  step: "sending" | "waiting" | "trial" | "done" | "failed";
  /** How much of the file it has. Older firmware doesn't say that. */
  percent?: number;
  reason?: string;
  code?: number;
  /** It was asked, and has said nothing yet. */
  asked?: true;
  /** When the download or the trial of the new firmware began. */
  since: number;
  /** When it said something last. */
  last: number;
};

const isOver = ({ step }: Update) => step === "done" || step === "failed";

/** What belongs to the newest update. */
const newest = (heard: Heard[]) =>
  heard.slice(Math.max(0, heard.findLastIndex(({ said }) => said.status === "started")));

const after = (now: Update | undefined, { at, said }: Heard): Update | undefined => {
  if (now && isOver(now)) return now;
  const since = now?.since ?? at;
  switch (said.status) {
    case "started":
      return { step: "sending", since: at, last: at };
    case "progress":
      return { step: "sending", percent: said.percent, since, last: at };
    case "waiting": {
      const { percent, reason } = said;
      return { step: "waiting", percent, reason, since, last: at };
    }
    case "rebooting":
      return { step: "trial", since: at, last: at };
  }
  // The rest says nothing without an update that it is about.
  if (!now) return;
  if (said.status === "complete") return { step: "done", since, last: at };
  if (said.status === "failed") {
    const { reason, code } = said;
    return { step: "failed", reason, code, since, last: at };
  }
  return { ...now, last: at };
};

/** How far the newest update is, from all that was heard. `ordered` is when somebody asked for one. */
export const updateOf = (heard: Heard[], ordered?: number): Update | undefined =>
  newest(heard).reduce(
    after,
    ordered === undefined
      ? undefined
      : { step: "sending", asked: true, since: ordered, last: ordered },
  );

/** Over a SIM card there can be half a minute between two messages. */
const QUIET = 60_000;
/** A device gives up a download, and a firmware that can't connect, after an hour. Then it may need a while to say so. */
const MOST = 75 * 60_000;
/** An update that still runs began no longer ago: a download, and then a trial. */
export const LOOK_BACK = 2 * MOST;

export type Stage =
  | Update["step"]
  /** Nothing was heard for a while. A device without a connection can't say that it has none. */
  | "quiet"
  /** Nobody knows how it ended. */
  | "unknown";

/** `heardAt` is when something came in last, by the clock of this computer. */
export const stageAt = (update: Update, heardAt: number, now: number): Stage => {
  if (isOver(update)) return update.step;
  if (now - update.since > MOST) return "unknown";
  return update.step === "sending" && now - heardAt > QUIET ? "quiet" : update.step;
};
export const isQuiet = (heardAt: number, now: number) => now - heardAt > QUIET;
export const isRunning = (stage?: Stage) =>
  !!stage && !["done", "failed", "unknown"].includes(stage);

/** In its own words, a device that goes back to the firmware before says only "Rolled back". */
export const wentBack = (reason?: string) => /rolled back/i.test(reason ?? "");

/** What is worth a line: each thing once, and after a break that it goes on. */
export const storyOf = (heard: Heard[]): Reported[] => {
  const story: Reported[] = [];
  for (const { said } of newest(heard)) {
    const before = story.at(-1);
    if (said.status === "progress" && before?.status !== "waiting") continue;
    if (JSON.stringify(said) !== JSON.stringify(before)) story.push(said);
  }
  return story;
};
