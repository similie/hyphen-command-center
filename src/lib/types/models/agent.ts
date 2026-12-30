import type { UUID } from "./base-model";

/** What somebody chooses when they connect an agent, such as Claude. */
export type NewAgent = {
  name: string;
  /** Only the devices of these sites. Null is the whole fleet, also later. */
  sites: UUID[] | null;
  /** How long its key works. Null is until somebody ends it. */
  days: number | null;
};

/** An agent on the Agents page. Its key is shown once and never again. */
export type ListedAgent = {
  uid: UUID;
  name: string;
  person: { uid: UUID; name: string };
  sites: UUID[] | null;
  /** The last characters of its key, to tell two apart. */
  ending: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  /** Whether its person may still have one. */
  allowed: boolean;
};

export type ConnectedAgent = { agent: ListedAgent; key: string };
