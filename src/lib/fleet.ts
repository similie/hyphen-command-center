import {
  DeviceModel,
  DeviceStream,
  type IDevice,
  type ISite,
  type LatestReading,
} from "$lib/api";

/** More than anyone has in one install today. */
const EVERY = 5000;
const DAY = 24 * 60 * 60 * 1000;

export const allDevices = () =>
  new DeviceModel().find().sort({ name: "ASC" }).limit(EVERY).fetch();

export const inSite = (devices: IDevice[], site?: IDevice["site"] | ISite["id"]) =>
  devices.filter((device) => device.site === site);

/** The messages of one device in the last 24 hours, oldest first. */
export const lastDay = async (identity: string, now = Date.now()) => {
  const rows = await new DeviceStream()
    .find({
      device: identity,
      createdAt: { ">=": new Date(now - DAY).toISOString() },
    } as any)
    .sort({ createdAt: "DESC" })
    .limit(500)
    .fetch();
  return {
    from: now - DAY,
    to: now,
    messages: rows.reverse().map((row) => {
      const at = +new Date((row as unknown as { createdAt: string }).createdAt);
      try {
        const bytes = (row.payload as { data: number[] }).data;
        const text = new TextDecoder().decode(new Uint8Array(bytes));
        return { at, content: JSON.parse(text) as unknown };
      } catch {
        return { at, content: null };
      }
    }),
  };
};
export type LastDay = Awaited<ReturnType<typeof lastDay>>;

/** The device that reported last. */
export const newest = (found: LatestReading[]) =>
  found
    .filter(({ message }) => message)
    .sort(
      (a, b) =>
        +new Date(b.message!.receivedAt) - +new Date(a.message!.receivedAt),
    )[0];
