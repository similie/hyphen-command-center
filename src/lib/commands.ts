import type {
  CommandInput,
  ICommandDescription,
  IDeviceConfig,
} from "$lib/api/ellipsies/types";

/** How far a command got. Only "confirmed" means that the device did it. */
export type Stage =
  /** Goes out after the next message of the device. */
  | "waiting"
  /** The device still has time to answer. */
  | "sent"
  /** No answer yet, and it goes out again after the next message. */
  | "repeating"
  | "confirmed"
  /** Nobody described what its answers mean. */
  | "answered"
  | "refused"
  /** Sent, and nobody knows whether it worked. */
  | "silent"
  | "unsent"
  | "canceled"
  /** Canceled after it was sent. */
  | "stopped";

type Known = Pick<IDeviceConfig, "state" | "sentCount" | "meta">;
const passed = (moment: string | undefined, now: number) =>
  !!moment && Date.parse(moment) <= now;

export const stageOf = ({ state, sentCount, meta }: Known, now: number): Stage => {
  if (state === 1) return meta.described ? "confirmed" : "answered";
  if (state === -1) return "refused";
  if (state === 2) return sentCount ? "stopped" : "canceled";
  const over = state === 3 || passed(meta.until, now);
  if (!sentCount) return over ? "unsent" : "waiting";
  if (state === 0 && !passed(meta.answerBy, now)) return "sent";
  return !over && meta.repeat ? "repeating" : "silent";
};
/** Something can still happen with it. */
export const isOpen = (stage: Stage) =>
  stage === "waiting" || stage === "sent" || stage === "repeating";

type Described = Pick<ICommandDescription, "type" | "name" | "profile">;
const fits = (pattern: string, name: string) =>
  pattern.endsWith("*")
    ? name.startsWith(pattern.slice(0, -1))
    : pattern === name;

/** The closest one: for this profile first, then the most exact name. As in the API. */
export const describe = <T extends Described>(
  all: T[],
  type: string,
  name: string,
  profile?: string | null,
): T | undefined => {
  const weight = (d: T) =>
    (d.profile ? 100_000 : 0) + (d.name.endsWith("*") ? d.name.length : 10_000);
  return all
    .filter(
      (d) =>
        d.type === type &&
        (!d.profile || d.profile === profile) &&
        fits(d.name, name),
    )
    .sort((a, b) => weight(b) - weight(a))[0];
};

/** "15 minutes", "Analog". As it came when nobody described it. */
export const inWords = (
  input: Partial<CommandInput> | undefined,
  value: string | null | undefined,
) => {
  if (input?.secret || value === null || value === undefined) return "";
  const choice = input?.choices?.find((one) => one.value === value);
  if (choice) return choice.label;
  return input?.unit && value !== "" ? `${value} ${input.unit}` : value;
};

/** An answer from the live feed can be here before the reply to sending it. */
export const isNewer = (known: Pick<Known, "state" | "sentCount">, next: Pick<Known, "state" | "sentCount">) =>
  next.state !== 0 ||
  (known.state === 0 && next.sentCount >= known.sentCount);

/** The device says later whether the settings work. Its answer only says that it tries them. */
export const CHANGE_SETTINGS = "changeSettings";

/** How HyphenOS takes sensors. Nothing is sent to a device without them. */
export const SENSOR_COMMANDS = {
  add: "addDevice",
  remove: "removeDevice",
  list: "showDevices",
};
