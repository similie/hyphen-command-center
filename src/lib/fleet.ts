import {
  DeviceModel,
  LocalSocket,
  type IDevice,
  type ISite,
  type LatestReading,
} from "$lib/api";
import type { Events } from "$lib/device-list";
import type { FireHoseEvent, SocketMessage } from "$lib/types";

/** More than anyone has in one install today. */
const EVERY = 5000;

export const allDevices = () =>
  new DeviceModel().find().sort({ name: "ASC" }).limit(EVERY).fetch();

export const inSite = (devices: IDevice[], site?: IDevice["site"] | ISite["id"]) =>
  devices.filter((device) => device.site === site);

/** The device that reported last. */
export const newest = (found: LatestReading[]) =>
  found
    .filter(({ message }) => message)
    .sort(
      (a, b) =>
        +new Date(b.message!.receivedAt) - +new Date(a.message!.receivedAt),
    )[0];

/** Messages come in all the time. A page takes them over this often. */
const TOGETHER = 700;
/** What the devices send, some at a time. Gives back how to stop. */
export const followDevices = (take: (events: Events) => void) => {
  let waiting: Events = new Map();
  let batch: ReturnType<typeof setTimeout> | undefined;
  const heard = (event: SocketMessage<FireHoseEvent>) => {
    const id = String(event.device?.id ?? "");
    if (!id) return;
    waiting.set(id, [...(waiting.get(id) ?? []), event]);
    batch ??= setTimeout(() => {
      batch = undefined;
      const events = waiting;
      waiting = new Map();
      take(events);
    }, TOGETHER);
  };
  LocalSocket.instance.listen("devices", heard);
  return () => {
    LocalSocket.instance.forget("devices", heard);
    clearTimeout(batch);
  };
};
