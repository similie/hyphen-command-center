import type { Stage } from "./commands.ts";

/** One version of the finished firmware, the same for every board of its kind. */
export type Firmware = {
  id: string;
  software: string;
  version: string;
  /** The kind of board. */
  board: string;
  size: number;
  sha256: string;
  key: string;
  /** "web" when Hyphen fetched it by itself. */
  source: "web" | "file";
  /** Who loaded it by hand. */
  by: string | null;
  at: string;
};
export type Firmwares = {
  /** Where Hyphen looks for new versions, when it does. */
  from: string | null;
  looked: { at: string; problem?: string } | null;
  /** The newest first, for each kind of board. */
  versions: Firmware[];
};
/** What a board gets over USB, each file in base64 and with its place. */
export type BoardFiles = { files: { address: number; name: string; data: string }[] };

export const boardsOf = (versions: Firmware[], current?: string | null) =>
  [...new Set([...versions.map(({ board }) => board), ...(current ? [current] : [])])].sort();

/** "2.2 MB" */
export const megabytes = (size: number, locale?: string) =>
  `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(size / 1_000_000)} MB`;

/** What the last heartbeat says about the firmware on a device. */
export type OnBoard = {
  /** Its settings are beside its firmware, so it can run the finished one. */
  own: boolean;
  /** It runs the finished one, and refuses any file that isn't signed. */
  signed: boolean;
};
export const onBoard = (sys?: { own?: unknown; signed?: unknown } | null): OnBoard => ({
  own: sys?.own === true,
  signed: sys?.signed === true,
});

/** How far new settings got, after the device answered that it takes them. */
export type Trial =
  | "trying"
  | "kept"
  /** It has them, but is online in another way, so nobody knows whether they work. */
  | "unused"
  /** It went back to the ones before, and why. */
  | "wifi"
  | "offline"
  | "restart"
  | "back";

/** `said` is the last thing every heartbeat repeats, such as "<order> back wifi". */
export const trialOf = (order: string, stage: Stage, said?: string | null): Trial | undefined => {
  const [id, how, why] = String(said ?? "").split(" ");
  if (id === order && how === "kept") return why === "unused" ? "unused" : "kept";
  if (id === order && how === "back") {
    return why === "wifi" || why === "offline" || why === "restart" ? why : "back";
  }
  // The device can be quicker with its news than with its answer.
  return (id === order && how === "trial") || stage === "confirmed" || stage === "answered"
    ? "trying"
    : undefined;
};
