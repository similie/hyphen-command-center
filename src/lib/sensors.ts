import type { ISensor } from "$lib/api/ellipsies/types";

type OnDevice = Pick<ISensor, "id" | "sensorType"> & { key: string };
export type Room = {
  /** The free ones. Empty when the sensor doesn't use a pin. */
  pins?: string[];
  /** Why it doesn't fit: its own limit, the device, no free pin, or it is there. */
  full?: "same" | "device" | "pins" | "here";
};

const isBus = ({ sensorType }: Pick<ISensor, "sensorType">) =>
  sensorType === "sdi-12";
/** "name:pin", or "name:address:pin" on an SDI-12 wire. */
const pinOf = (one: OnDevice) => one.key.split(":")[isBus(one) ? 2 : 1];

/** Whether one more fits on a device. The API has the last word. */
export const roomFor = (
  sensor: Pick<ISensor, "id" | "pins" | "max" | "sensorType">,
  current: OnDevice[],
  most?: number | null,
): Room => {
  if (most && current.length >= most) return { full: "device" };
  const same = current.filter(({ id }) => id === sensor.id).length;
  if (sensor.max > 0 && same >= sensor.max) return { full: "same" };
  const pins = (sensor.pins ?? []).filter(Boolean);
  if (!pins.length)
    return same && !isBus(sensor) ? { full: "here" } : { pins };
  const used = current
    .filter((other) => !(isBus(sensor) && isBus(other)))
    .map(pinOf);
  const free = pins.filter((pin) => !used.includes(pin));
  return free.length ? { pins: free } : { full: "pins" };
};
