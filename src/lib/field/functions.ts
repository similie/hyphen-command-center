import type { ICommandDescription } from "$lib/api/ellipsies/types";
import { describe } from "../commands.ts";

export type Offered = { name: string; about: ICommandDescription };

/** Short for something, however somebody typed it. */
const SHORT_FOR = new Set(
  "ADC API APN BLE CPU DNS GPIO GPS HTTP HTTPS ID IP LED LTE MAC MQTT NTP OTA PIN SDI SIM SSID TCP TLS UDP URL USB UTC".split(" "),
);

/** What a device calls a function, to read: "setBatterySleepThreshold" is "Set battery sleep threshold". */
export const nameInWords = (name: string) => {
  const words = name
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1 $2")
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
    .split(/[\s_-]+/)
    .filter(Boolean)
    // An abbreviation such as APN stays as it is.
    .map((word) => {
      if (SHORT_FOR.has(word.toUpperCase())) return word.toUpperCase();
      if (word.toLowerCase() === "wifi") return "WiFi";
      return /^\p{Lu}{2,}\d*$/u.test(word) ? word : word.toLowerCase();
    })
    .join(" ");
  return words ? words[0].toUpperCase() + words.slice(1) : name;
};

/**
 * The functions of a device that somebody described, by name. One that nobody
 * described is only counted: a phone in the rain isn't the place to guess.
 */
export const functionsOf = (
  catalog: unknown,
  commands: ICommandDescription[],
  profile?: string | null,
) => {
  const { functions } = (catalog ?? {}) as { functions?: unknown };
  const names = Array.isArray(functions)
    ? functions.filter((name) => typeof name === "string")
    : [];
  const offered: Offered[] = [];
  let unknown = 0;
  for (const name of [...new Set(names)].sort()) {
    const about = describe(commands, "Function", name, profile);
    if (!about) unknown += 1;
    else if (about.listed) offered.push({ name, about });
  }
  // What needs a second thought comes last.
  offered.sort((a, b) => Number(!!a.about.confirm) - Number(!!b.about.confirm));
  return { offered, unknown };
};

const accepts = ({ input }: ICommandDescription, value: string) => {
  const text = value.trim();
  if (input.kind === "choice") {
    return !!input.choices?.some((choice) => choice.value === text);
  }
  if (input.kind !== "number") return true;
  const number = Number(text);
  return (
    text !== "" &&
    number >= (input.min ?? -Infinity) &&
    number <= (input.max ?? Infinity) &&
    (!input.whole || Number.isInteger(number))
  );
};

/**
 * What an answer means, as in the API: a function often answers with the value
 * it was given, even if that is -1.
 */
export const isRefused = (
  about: ICommandDescription,
  value: string,
  answer: unknown,
) => {
  const text = String(answer);
  const refusal = about.refusals.find((one) => one.answer === text);
  if (!refusal || (text === value.trim() && accepts(about, value))) {
    return undefined;
  }
  return { reason: refusal.reason };
};
