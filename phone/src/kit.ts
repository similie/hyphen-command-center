import { t } from "$lib/i18n";
import { bluetooth, type Client } from "$lib/field/bluetooth";
import { carry, type Bag, type Carried } from "$lib/field/bag";
import type { Radio } from "$lib/field/radio";
import type { FieldPayload } from "$lib/field/link";
import { PracticeDevice } from "$lib/field/practice";
import type { IHighlight, LatestReading } from "$lib/api/ellipsies/types";
import { BleClient } from "@capacitor-community/bluetooth-le";
import { Capacitor } from "@capacitor/core";

/** What a visit works with: the devices of a Command Center, or practice. */
export type Kit = {
  bag: Bag;
  keyOf: (device: Carried) => string | undefined;
  radio?: Radio;
  /** Only when the device isn't real: holds its button. */
  hold?: (device: Carried) => void;
  /** The device isn't real. */
  pretend: boolean;
  /** Nothing of it is kept or sent. */
  practice: boolean;
};

export const bytesOf = (base64: string) =>
  Uint8Array.from(atob(base64), (one) => one.charCodeAt(0));

const TICK = 15_000;
/** So that somebody sees what "Not ready to leave" looks like, once. */
const TROUBLE = 40_000;

/** Something for every value that somebody highlighted, whatever it is. */
const payloadFor = (
  { device, sensors }: Carried,
  highlights: IHighlight[],
  silent = false,
): Omit<FieldPayload, "age_s"> => {
  const payload: Record<string, number> = {};
  const wobble = Math.sin(Date.now() / 60_000);
  for (const { sources } of highlights) {
    for (const source of sources) {
      const mine = sensors.filter(({ sensor }) => sensor === source.sensor);
      const names = mine.map(({ key }) => {
        const number = key.split(":")[1];
        return number ? `${source.key}_${number}` : source.key;
      });
      if (source.profile && source.profile === device.profile) names.push(source.key);
      const scale = Math.abs(source.scale ?? 1);
      const around = (source.scale ?? 1) < 0 ? 2.8 : 21.5;
      const value = (around + wobble * 0.04) / scale;
      const none = source.noReading?.[0] ?? null;
      for (const name of names) {
        payload[name] = silent && source.ask ? (none as number) : Number(value.toFixed(3));
      }
    }
  }
  return { topic: "Hy/Post/Practice", sent: !silent, data: { payload } };
};

/** A device that isn't there, with a day's work to do. */
const startDevice = (
  carried: Carried,
  key: Uint8Array,
  highlights: () => IHighlight[],
  functions: string[],
) => {
  const status = {
    online: false,
    network: "none" as const,
    signal: 4,
    attempts: 6,
    radio_off: false,
    stored: 3,
    sd: true,
    battery_ok: true,
    battery_v: 4.06,
    battery_pct: 92,
    solar_v: 6.3,
  };
  const known = {
    reboot: () => {
      setTimeout(() => device.drop(), 300);
      return 1;
    },
    setPublicationInterval: (value: string) =>
      Number(value) >= 1 && Number(value) <= 15 ? 1 : 0,
  };
  const device = new PracticeDevice({
    identity: carried.device.identity,
    bleKey: key,
    status,
    functions: {
      ...Object.fromEntries(functions.map((name) => [name, () => 1])),
      ...known,
    },
  });
  device.busyMs = 1200;
  let troubledUntil = Date.now() + TROUBLE;
  const measure = () => {
    const troubled = Date.now() < troubledUntil;
    if (!troubled)
      Object.assign(status, { online: true, network: "cellular", signal: 19, attempts: 0, stored: 0 });
    device.log(troubled ? "MODEM attempt 6, signal 4" : "SIGNAL 19");
    device.measure(payloadFor(carried, highlights(), troubled));
    device.log(troubled ? "STORED 3 waiting" : "MQTT publish sent");
  };
  measure();
  setInterval(measure, TICK);
  setInterval(() => device.log("LOOP age 41 ms"), 4_000);
  return Object.assign(device, {
    begin: () => {
      if (!device.open) troubledUntil = Date.now() + TROUBLE;
      measure();
    },
  });
};

// ---------------------------------------------------------------- practice
const highlight = (values: Partial<Omit<IHighlight, "id">> & { id: string }) =>
  ({ decimals: 1, show: "line", position: 0, sources: [], ...values }) as unknown as IHighlight;

const practiceBag = (): Bag => {
  const highlights = [
    highlight({
      id: "practice-level",
      name: t("Level"),
      unit: "m",
      decimals: 2,
      sources: [
        {
          sensor: "practice-distance",
          key: "dist",
          scale: -0.001,
          ask: t("Height of the sensor above the zero of the gauge"),
          noReading: [-9999],
        },
      ],
    }),
    highlight({
      id: "practice-air",
      name: t("Air temperature"),
      unit: "°C",
      position: 1,
      sources: [{ sensor: "practice-weather", key: "t" }],
    }),
  ];
  const about = (name: string, values: object) => ({
    id: `practice-${name}`,
    type: "Function",
    name,
    input: { kind: "none" },
    refusals: [],
    repeat: false,
    listed: true,
    ...values,
  });
  const latest = {
    device: {
      id: "practice",
      name: t("Practice device"),
      identity: "practice00c0ffee",
      meta: {},
    },
    sensors: [
      { key: "distance", sensor: "practice-distance" },
      { key: "weather", sensor: "practice-weather" },
    ],
    settings: [
      { key: "distance", nickname: null, overrides: { dist: { offset: 4.2 } } },
    ],
    message: null,
  } as unknown as LatestReading;
  return {
    highlights,
    devices: [carry(latest, highlights)],
    sites: [],
    sensors: [
      { id: "practice-distance", name: t("Distance sensor") },
      { id: "practice-weather", name: t("Weather station") },
    ] as unknown as Bag["sensors"],
    profiles: [],
    commands: [
      about("setPublicationInterval", {
        description: t("How often it sends its readings"),
        input: { kind: "number", min: 1, max: 15, whole: true, unit: t("minutes") },
        refusals: [{ answer: "0", reason: t("It takes 1 to 15 minutes") }],
      }),
      about("reboot", {
        description: t("Restarts the device"),
        confirm: t("This closes the link. Right after an update it also undoes the update."),
      }),
    ] as unknown as Bag["commands"],
    visits: [],
  };
};

let practice: Kit | undefined;
/** Works for everybody, without an account, a signal or a device. */
export const practiceKit = (): Kit => {
  if (practice) return practice;
  const bag = practiceBag();
  const key = crypto.getRandomValues(new Uint8Array(32));
  const device = startDevice(bag.devices[0], key, () => bag.highlights, []);
  const inWords = btoa(String.fromCharCode(...key));
  return (practice = {
    bag,
    keyOf: () => inWords,
    radio: device,
    hold: () => {
      device.begin();
      if (!device.open) device.holdButton();
    },
    pretend: true,
    practice: true,
  });
};

// ----------------------------------------------------------------- pretend
/**
 * To build the app with: the devices of a test install, played by this phone.
 * Everything else is real, so a visit really is sent.
 */
class PretendRadio implements Radio {
  private readonly devices = new Map<string, ReturnType<typeof startDevice>>();
  private found?: Parameters<Radio["scan"]>[0];
  private stops: (() => Promise<void>)[] = [];

  public hold(carried: Carried, key: string, bag: Bag) {
    const { identity } = carried.device;
    let device = this.devices.get(identity);
    if (!device) {
      const functions = bag.commands.flatMap(({ type, name }) =>
        type === "Function" && !name.endsWith("*") ? [name] : [],
      );
      device = startDevice(carried, bytesOf(key), () => bag.highlights, functions);
      this.devices.set(identity, device);
      if (this.found) void device.scan(this.found).then((stop) => this.stops.push(stop));
    }
    device.begin();
    if (!device.open) device.holdButton();
  }

  public scan: Radio["scan"] = async (found) => {
    this.found = found;
    this.stops = await Promise.all([...this.devices.values()].map((one) => one.scan(found)));
    return async () => {
      this.found = undefined;
      await Promise.all(this.stops.map((stop) => stop()));
      this.stops = [];
    };
  };

  public connect: Radio["connect"] = (id, heard, askCode) => {
    const device = this.devices.get(id.replace("practice-", ""));
    if (!device) return Promise.reject(new Error("Not found"));
    return device.connect(id, heard, askCode);
  };
}
const playing = import.meta.env.VITE_PRETEND === "1" ? new PretendRadio() : undefined;

export const realKit = (bag: Bag, keys: Record<string, string>): Kit => {
  const keyOf = ({ device }: Carried) => keys[device.id as string];
  return {
    bag,
    keyOf,
    radio:
      playing ??
      (Capacitor.isNativePlatform()
        ? bluetooth(BleClient as unknown as Client)
        : undefined),
    ...(playing && {
      hold: (device: Carried) => {
        const key = keyOf(device);
        if (key) playing.hold(device, key, bag);
      },
    }),
    pretend: !!playing,
    practice: false,
  };
};
