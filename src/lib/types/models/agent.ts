import type { UUID } from "./base-model";

/** Each one also has what is before it. The API reads the same words. */
export type AgentRight = "look" | "safe" | "all";

/** What its person can change later too. */
export type AgentSettings = Pick<NewAgent, "name" | "may" | "sites">;

/** What somebody chooses when they connect an agent, such as Claude. */
export type NewAgent = {
  name: string;
  may: AgentRight;
  /** Only the devices of these sites. Null is the whole fleet, also later. */
  sites: UUID[] | null;
  /** How long its key works. Null is until somebody ends it. */
  days: number | null;
};

/** An agent on the Agents page. It has a key, or it signs in from a program. */
export type ListedAgent = {
  uid: UUID;
  name: string;
  person: { uid: UUID; name: string };
  may: AgentRight;
  sites: UUID[] | null;
  /** The last characters of its key, to tell two apart. */
  ending: string | null;
  /** What the program it signs in from calls itself. */
  program: string | null;
  /** Whether that program can still come in without asking its person again. */
  signedIn: boolean;
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  /** Whether its person may still have one. */
  allowed: boolean;
};

export type ConnectedAgent = { agent: ListedAgent; key: string };

/** A program with a client ID that somebody made here. */
export type AgentProgram = {
  /** Its client ID. */
  uid: UUID;
  name: string;
  addresses: string[];
  person: { uid: UUID; name: string };
  createdAt: string;
};
export type NewAgentProgram = Pick<AgentProgram, "name" | "addresses">;
/** The secret is shown once and never again. */
export type MadeAgentProgram = { program: AgentProgram; secret: string };
