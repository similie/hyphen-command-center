import {
  DeviceModel,
  type IDevice,
  type ISite,
  type LatestReading,
} from "$lib/api";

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
