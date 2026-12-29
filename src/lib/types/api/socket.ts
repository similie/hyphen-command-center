import type { IDevice } from "$lib/api";
import type { UUID } from "../models";

export interface SocketMessage<T = any> {
  topic: string;
  message?: T;
  data?: T;
  _uid?: UUID;
  device?: IDevice;
  targetClientId?: string; // Optional: specifies the recipient client ID
}
export type SocketMessageCallback<T> = (message: SocketMessage<T>) => void;

export type FireHoseEvent = {
  topic: string;
  message: string;
  /** Who sent it, when it came from a device of the fleet. */
  device?: { id: string; identity: string; name: string; site?: string | null };
};
