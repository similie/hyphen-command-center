import type { IDeviceProfile } from "$lib/api/ellipsies/types";
import { settingsOf, valueOf, type Setting } from "./profiles.ts";

export type FlashOptions = {
  flashMode: string;
  flashFreq: string;
  flashSize: string;
  eraseAll: boolean;
  baudRate: number;
};
export type FlashFile = { address: number; data: string };

export const flashOptions = (): FlashOptions => ({
  flashMode: "dio",
  flashFreq: "40m",
  flashSize: "16MB",
  eraseAll: false,
  baudRate: 460800,
});

/** What a profile asks when somebody flashes a device, filled in as the profile says. */
export const asked = ({
  configSchema,
  defConfigSchema,
}: Pick<IDeviceProfile, "configSchema" | "defConfigSchema">): Setting[] => {
  const kinds = configSchema ?? {};
  const values = Object.entries(defConfigSchema ?? {}).filter(
    ([key, value]) => key in kinds && value !== undefined && value !== null,
  );
  return settingsOf(kinds, Object.fromEntries(values));
};

/** Only text, numbers and yes or no can be changed here. The rest belongs to the profile. */
export const isTyped = ({ kind }: Setting) =>
  kind !== "array" && kind !== "object";

/** The answers for the build, each as the kind of value the profile says. */
export const answersOf = (rows: Setting[]): Record<string, unknown> =>
  Object.fromEntries(
    rows.map(({ key, kind, text, was }) => [
      key,
      was && was.text === text ? was.raw : text === "" ? "" : valueOf(text, kind),
    ]),
  );

const BUILD = /__BUILD_ID__:([\w-]+)/;

/** The build tells what it does as lines that start with "data:". */
export const fromBuild = (chunk: string) => ({
  text: chunk
    .split("\n")
    .map((line) => line.replace(/^data: ?/, "").trimEnd())
    .filter((line) => line && !BUILD.test(line) && !line.startsWith("event:"))
    .join("\n"),
  build: chunk.match(BUILD)?.[1],
});

const COLOURS = /\u001b\[[0-9;?]*[A-Za-z]/g;
const MOST = 60_000;

/** The log with something more at the end. It is only ever text, whatever a device prints. */
export const longer = (log: string, more: string) => {
  const all = log + more.replace(COLOURS, "").replace(/\r\n?/g, "\n");
  if (all.length <= MOST) return all;
  const rest = all.slice(-MOST);
  return rest.slice(rest.indexOf("\n") + 1);
};

export type Reported =
  | { status: "started" | "rebooting" | "complete" }
  | { status: "progress"; percent: number }
  | { status: "failed"; reason?: string; code?: number }
  | { status: "other"; text: string };

/** What a device says about an update over the air. */
export const reported = (message: unknown): Reported => {
  let said: any;
  try {
    said = typeof message === "string" ? JSON.parse(message) : message;
  } catch {
    // Then it is shown as it is.
  }
  switch (said?.status) {
    case "started":
    case "rebooting":
    case "complete":
      return { status: said.status };
    case "progress":
      return {
        status: "progress",
        percent: Math.min(100, Math.max(0, Math.round(Number(said.progress) || 0))),
      };
    case "failed":
    case "error":
      return {
        status: "failed",
        ...(said.error && { reason: String(said.error) }),
        ...(Number(said.code) && { code: Number(said.code) }),
      };
  }
  return { status: "other", text: String(said?.status ?? message ?? "") };
};

/** Where the parts of an ESP32 image usually go. */
export const PLACES = [
  { address: 0x1000, name: "Bootloader" },
  { address: 0x8000, name: "Partition table" },
  { address: 0x10000, name: "Application" },
  { address: 0x590000, name: "OTA data" },
  { address: 0xb10000, name: "SPIFFS data" },
];
