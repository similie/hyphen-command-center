import type { UUID } from "$lib/types";
import type { IDeviceConfig } from "./device";

/** What holds for every agent, whoever connected it. */
export type AgentRules = {
  /** What an agent does can reach a device, as far as its connection may. */
  control: boolean;
  /** Nobody gets an answer until an admin lets them in again. */
  stopped: boolean;
  /** To devices, for each connection in a minute. */
  orders: number;
  looks: number;
};
/** The most that an admin can choose. The API has the same. */
export const MOST_ORDERS = 100;
export const MOST_LOOKS = 600;

/** One time that an agent asked for something. */
export type AgentCall = {
  id: UUID;
  createdAt: string;
  tool: string;
  asked: Record<string, unknown>;
  /** Why it wasn't done, as the agent was told. */
  problem?: string | null;
  took: number;
  /** What it gave a device. */
  order?: IDeviceConfig;
  device?: { id: UUID; name: string };
};
