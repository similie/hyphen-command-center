import type {
  IDeviceProfile,
  IHighlight,
  LatestReading,
} from "$lib/api/ellipsies/types";
import { mainReading, readingsOf, type Reading } from "../highlights.ts";
import type { FieldPayload, FieldStatus } from "./link.ts";

/** Words to translate, with what goes in them. */
export type Words = { id: string; values?: Record<string, string | number> };
export type Row = {
  key: string;
  title: Words;
  text: Words;
  /** "bad" needs someone before they leave. "note" is only good to know. */
  state: "good" | "note" | "bad";
  help?: Words;
};
export type Known = Pick<LatestReading, "device" | "sensors" | "settings">;
export type Checked = {
  ready: boolean;
  main?: Reading;
  readings: Reading[];
  rows: Row[];
};

/** The same as in the API, for a profile that doesn't say what is low. */
const BATTERY_LOW = 30;
const NO_SIGNAL = 99;

const network = (status: FieldStatus): Row => {
  const { signal = NO_SIGNAL } = status;
  const measured = status.network !== "wifi" && signal !== NO_SIGNAL;
  const row = { key: "network", title: { id: "Network" } };
  if (status.online) {
    const text = measured
      ? { id: "Online, cellular, signal {signal} of 31", values: { signal } }
      : { id: status.network === "wifi" ? "Online, WiFi" : "Online" };
    return { ...row, text, state: "good" };
  }
  const safe = "Readings are safe on the device meanwhile.";
  if (status.radio_off) {
    const text = { id: "The radio is off for now, to save the battery" };
    return { ...row, text, state: "bad", help: { id: safe } };
  }
  return {
    ...row,
    text: status.attempts
      ? {
          id: "Trying to connect, attempt {count}",
          values: { count: status.attempts },
        }
      : { id: "Not connected" },
    state: "bad",
    help: measured
      ? {
          id: "Signal is {signal} of 31. Raise or turn the antenna. Readings are safe on the device meanwhile.",
          values: { signal },
        }
      : {
          id: "Raise or turn the antenna, and check its cable. Readings are safe on the device meanwhile.",
        },
  };
};

/** Percent, because that is what the device says over Bluetooth. */
const batteryLow = ({ battery }: NonNullable<IDeviceProfile["problems"]>) => {
  if (battery?.on === false) return 0;
  const inPercent = !battery?.key && [undefined, "", "%"].includes(battery?.unit);
  return (inPercent && battery?.below) || BATTERY_LOW;
};

const battery = (status: FieldStatus, below: number): Row => {
  const row = { key: "battery", title: { id: "Battery" } };
  if (!status.battery_ok) {
    return { ...row, text: { id: "None found" }, state: "note" };
  }
  const { battery_pct: percent, battery_v: volts } = status;
  const text =
    percent !== undefined && volts !== undefined
      ? { id: "{percent}%, {volts} V", values: { percent: Math.round(percent), volts: volts.toFixed(2) } }
      : { id: "Working" };
  return percent !== undefined && percent < below
    ? {
        ...row,
        text,
        state: "bad",
        help: { id: "Check the solar panel and its cable." },
      }
    : { ...row, text, state: "good" };
};

const stored = (count: number, online?: boolean): Row => ({
  key: "stored",
  title: { id: "Stored readings" },
  ...(count
    ? {
        text: {
          id: online
            ? "{count} kept, on their way"
            : "{count} kept, sent when back online",
          values: { count },
        },
        state: "note" as const,
      }
    : { text: { id: "None waiting" }, state: "good" as const }),
});

const sensor = (key: string, name: string, readings: Reading[]): Row => {
  const mine = readings.filter((one) => one.sensorKey === key);
  const silent = mine.filter(({ state }) => state !== "ok");
  // A sensor may be called "battery", like a line of the device itself.
  const row = { key: `sensor ${key}`, title: { id: "{name}", values: { name } } };
  // Two sensors under one name still means that both answer.
  if (!silent.length || silent.every(({ state }) => state === "shared")) {
    return { ...row, text: { id: "Reading" }, state: "good" };
  }
  return {
    ...row,
    text:
      silent.length === mine.length
        ? { id: "No reading" }
        : {
            id: "No reading for {names}",
            values: { names: silent.map(({ label }) => label).join(", ") },
          },
    state: "bad",
    help: {
      id: "Look for something in front of the sensor, or a loose cable. Then wait for the next reading.",
    },
  };
};

/**
 * Whether someone can leave this device alone. It is about the device and never
 * about the values that it measures. What the firmware didn't say is left out.
 */
export const checkDevice = ({
  status,
  latest,
  device,
  highlights,
  names = {},
  limits = {},
}: {
  status: FieldStatus;
  latest?: FieldPayload;
  device: Known;
  highlights: IHighlight[];
  /** What to call a sensor, by its key. */
  names?: Record<string, string>;
  limits?: IDeviceProfile["problems"];
}): Checked => {
  const readings = latest ? readingsOf(device, highlights, latest.data) : [];
  const rows: Row[] = [];
  if (status.online !== undefined) rows.push(network(status));
  if (status.battery_ok !== undefined)
    rows.push(battery(status, batteryLow(limits ?? {})));
  if (status.solar_v !== undefined)
    rows.push({
      key: "solar",
      title: { id: "Solar" },
      text: { id: "{volts} V", values: { volts: status.solar_v.toFixed(1) } },
      state: "good",
    });
  if (status.stored !== undefined)
    rows.push(stored(status.stored, status.online));
  if (status.sd !== undefined)
    rows.push({
      key: "card",
      title: { id: "SD card" },
      ...(status.sd
        ? { text: { id: "Working" }, state: "good" }
        : {
            text: { id: "Not found" },
            state: "note",
            help: {
              id: "Without a card, readings can get lost while the device is offline.",
            },
          }),
    });
  if (!latest) {
    rows.push({
      key: "reading",
      title: { id: "First reading" },
      text: { id: "The device hasn't measured since it started" },
      state: "bad",
      help: { id: "Wait for it. It appears here by itself." },
    });
  }
  const known = new Set(readings.map(({ sensorKey }) => sensorKey));
  const keys = new Set(latest ? device.sensors.map(({ key }) => key) : []);
  for (const key of keys) {
    if (known.has(key)) rows.push(sensor(key, names[key] ?? key, readings));
  }
  const picked = (device.device.meta as { mainReading?: string } | undefined)
    ?.mainReading;
  return {
    ready: rows.every(({ state }) => state !== "bad"),
    main: mainReading(readings, picked),
    readings,
    rows,
  };
};
