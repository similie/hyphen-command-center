import type { UUID } from "./base-model";

/** The second one also has the first. The API reads the same words. */
export type AppRight = "read" | "run";

/** What an admin can change later too. */
export type AppSettings = {
  name: string;
  may: AppRight;
  /** Only the devices of these sites. Null is the whole fleet, also later. */
  sites: UUID[] | null;
};
/** `days` is how long its key works. Null is until somebody ends it. */
export type NewApp = AppSettings & { days: number | null };

/** A program on the Apps page. */
export type ListedApp = AppSettings & {
  uid: UUID;
  /** Null when that admin isn't here any more. The key works all the same. */
  madeBy: { uid: UUID; name: string } | null;
  /** The last characters of its key, to tell two apart. */
  ending: string;
  paused: boolean;
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
};
/** The key is shown once and never again. */
export type AppWithKey = { app: ListedApp; key: string };
