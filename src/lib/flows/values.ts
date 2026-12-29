import type {
  FlowDocument,
  FlowStep,
  LatestReading,
} from "$lib/api/ellipsies/types";
import { kindOf } from "../messages.ts";
import { START, stepOf } from "./drawing.ts";

/**
 * Values from a message, as the API writes them: `{{ message.payload.t }}`.
 * Here it is only about offering them: the API decides what is right.
 */
type Settings = Record<string, any>;
const isObject = (value: unknown): value is Settings =>
  !!value && typeof value === "object" && !Array.isArray(value);

const PART =
  /^(?:\.?([^.[\]"'{}\s]+)|\[(\d+)\]|\["((?:[^"\\]|\\.)+)"\])/;
export const parsePath = (text: string): string[] | undefined => {
  if (!text || text.startsWith(".")) return undefined;
  const parts: string[] = [];
  for (let rest = text; rest; ) {
    const found = PART.exec(rest);
    if (!found || (found[1] && parts.length && !rest.startsWith(".")))
      return undefined;
    parts.push(found[1] ?? found[2] ?? found[3].replace(/\\(.)/g, "$1"));
    rest = rest.slice(found[0].length);
  }
  return parts;
};
/** The other way round: `payload["Soil temp"]`. */
export const pathOf = (parts: (string | number)[]) =>
  parts
    .map((part, i) => {
      if (typeof part === "number") return `[${part}]`;
      if (/[.[\]"'{}\s]/.test(part) || !part) return `[${JSON.stringify(part)}]`;
      return i ? `.${part}` : part;
    })
    .join("");
export const readAt = (value: unknown, path: string): unknown =>
  (path ? (parsePath(path) ?? [""]) : []).reduce<unknown>(
    (found, part) =>
      found && typeof found === "object" && Object.hasOwn(found, part)
        ? (found as Settings)[part]
        : undefined,
    value,
  );

export const reference = (path: string) => `{{ ${path} }}`;
/** What is between the braces, when there is nothing else. */
export const referenceIn = (value: unknown) => {
  const found =
    typeof value === "string"
      ? /^\s*\{\{([^{}]+)\}\}\s*$/.exec(value)?.[1].trim()
      : undefined;
  return found && parsePath(found) ? found : undefined;
};

export type Found = { path: string; value: unknown };
const MOST = 200;
/** Every value in a message, with the way to it. */
export const fieldsIn = (content: unknown): Found[] => {
  const found: Found[] = [];
  const walk = (value: unknown, path: (string | number)[]) => {
    if (found.length >= MOST || path.length > 8) return;
    if (value === null || typeof value !== "object") {
      if (path.length) found.push({ path: pathOf(path), value });
      return;
    }
    // The first few of a long list look like the rest.
    if (Array.isArray(value))
      value.slice(0, 4).forEach((item, i) => walk(item, [...path, i]));
    else
      for (const [key, item] of Object.entries(value))
        walk(item, [...path, key]);
  };
  walk(content, []);
  return found;
};

/** + stands for one part of a topic, and # for the rest. */
export const topicFits = (pattern: string, topic: string) => {
  const [asked, given] = [pattern.split("/"), topic.split("/")];
  for (const [i, part] of asked.entries()) {
    if (part === "#") return true;
    if (part !== "+" && part !== given[i]) return false;
    if (given[i] === undefined) return false;
  }
  return asked.length === given.length;
};

// ---------- real messages to choose fields from
export type Sample = {
  device: string;
  topic: string;
  at: string;
  content: unknown;
};
/** The last reading of each device that this flow would get, the newest first. */
export const samplesFrom = (
  latest: LatestReading[],
  topics: string[],
): Sample[] =>
  latest
    .flatMap(({ device, message }) =>
      message && isObject(message.content)
        ? [
            {
              device: device.name || device.identity,
              topic: message.topic,
              at: message.receivedAt,
              content: message.content,
            },
          ]
        : [],
    )
    .filter(({ topic }) =>
      topics.length
        ? topics.some((pattern) => topicFits(pattern, topic))
        : kindOf(topic) === "reading",
    )
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

/** `payload*` stands for `payload`, `payload-1` and so on. */
export const placesIn = (content: unknown, wanted: string[] = []) => {
  if (!wanted.length) return [""];
  return wanted.flatMap((place) => {
    if (!place.endsWith("*")) return [place];
    const start = place.slice(0, -1);
    return (isObject(content) ? Object.keys(content) : [])
      .filter((key) => key.startsWith(start))
      .map((key) => pathOf([key]));
  });
};
/** Where the readings usually are, so that a new step starts there. */
export const usualPlaces = (samples: Sample[]) => {
  const groups = new Set(
    samples.flatMap(({ content }) =>
      Object.keys(content as object).filter(
        (key) =>
          /^payload(-\d+)?$/.test(key) && isObject((content as Settings)[key]),
      ),
    ),
  );
  if (!groups.size) return [];
  return groups.size > 1 ? ["payload*"] : [...groups];
};

const write = (content: unknown, path: string, value: unknown): unknown => {
  const [part, ...rest] = path ? (parsePath(path) ?? []) : [];
  if (part === undefined) return value;
  const now = isObject(content) ? content : {};
  const next = rest.length
    ? write(now[part], pathOf(rest), value)
    : value;
  return { ...now, [part]: next };
};
const drop = (content: unknown, path: string): unknown => {
  const parts = parsePath(path) ?? [];
  const last = parts.pop();
  const around = readAt(content, pathOf(parts));
  if (last === undefined || !isObject(around)) return content;
  const { [last]: _gone, ...rest } = around;
  return write(content, pathOf(parts), rest);
};
/**
 * What other systems answered last, by the step that sends there. Undefined
 * for one that says nothing: then the message goes on as it was sent.
 */
export type Answers = Record<string, unknown>;
/** Names change on the way. Values that only the API can know stay empty. */
const after = (
  { id, kind, settings }: FlowStep,
  content: unknown,
  answers: Answers,
): unknown => {
  const rows = (value: unknown): Settings[] =>
    Array.isArray(value) ? value.filter(isObject) : [];
  if (kind === "fields") {
    const renames = rows(settings.rename);
    return placesIn(content, settings.in as string[]).reduce(
      (now, place) => {
        const group = readAt(now, place);
        if (!isObject(group)) return now;
        const made: Settings = {};
        for (const [key, value] of Object.entries(group)) {
          const names = renames.filter(({ from }) => from === key);
          for (const { to } of names) if (to) made[to] = value;
          if (!names.length && settings.others !== "drop") made[key] = value;
        }
        for (const { highlight, to } of renames)
          if (highlight && to) made[to] ??= undefined;
        return write(now, place, made);
      },
      content,
    );
  }
  if (kind === "set") {
    const set = rows(settings.set).reduce<unknown>((now, { field, value }) => {
      if (!field || !parsePath(field)) return now;
      const asked = referenceIn(value);
      const known = asked?.startsWith("message")
        ? readAt({ message: content }, asked)
        : asked
          ? undefined
          : value;
      return write(now, field, known);
    }, content);
    const gone = Array.isArray(settings.remove) ? settings.remove : [];
    return gone.reduce<unknown>((now, field) => drop(now, String(field)), set);
  }
  if (kind === "each") {
    const list = readAt({ message: content }, referenceIn(settings.list) ?? "");
    const all = isObject(list)
      ? Object.entries(list).map(([key, value]) => ({ key, value }))
      : list;
    return Array.isArray(all) ? all[0] : undefined;
  }
  if (kind === "collect") return [content];
  if (kind === "send") {
    if (!Object.hasOwn(answers, id)) return undefined;
    return answers[id] === undefined ? content : answers[id];
  }
  return content;
};

/** The steps on the first way from the start to this one. */
const wayTo = ({ wires }: FlowDocument, id: string) => {
  const way: string[] = [];
  for (let at = id; at !== START && !way.includes(at); ) {
    const from = wires.find(({ to }) => to === at)?.from;
    if (!from) return undefined;
    way.unshift(at);
    at = from;
  }
  return way.slice(0, -1);
};
/** What a message looks like when it reaches this step, as far as that is known here. */
export const contentAt = (
  drawing: FlowDocument,
  id: string,
  content: unknown,
  answers: Answers = {},
): unknown =>
  (wayTo(drawing, id) ?? []).reduce(
    (now, one) => after(stepOf(drawing, one)!, now, answers),
    content,
  );
/** What the steps before this one found, by name. Collected messages each had their own. */
export const foundBefore = (drawing: FlowDocument, id: string) => {
  const way = wayTo(drawing, id) ?? [];
  const from = way.findLastIndex((one) => stepOf(drawing, one)?.kind === "collect");
  return way.slice(from + 1).flatMap((one) => {
    const { kind, settings } = stepOf(drawing, one)!;
    const name = kind === "each" ? settings.keep : settings.as;
    const gives = ["ask", "remember", "each"].includes(kind);
    return gives && typeof name === "string" && name ? [{ name, kind }] : [];
  });
};

/** All fields in the messages of these devices, each with the newest value. */
export const fieldsAt = (
  drawing: FlowDocument,
  id: string,
  samples: Sample[],
  answers: Answers = {},
): Found[] => {
  const all = new Map<string, unknown>();
  for (const { content } of samples.slice(0, 50))
    for (const { path, value } of fieldsIn(contentAt(drawing, id, content, answers)))
      if (!all.has(path)) all.set(path, value);
  return [...all].slice(0, MOST).map(([path, value]) => ({ path, value }));
};

// ---------- a body that somebody writes
/**
 * JSON where it is JSON, and text otherwise. A value may stand there without
 * quotes, as people know it from templates: `{ "t": {{ message.payload.t }} }`.
 */
export const bodyFrom = (text: string): { value: unknown; odd: boolean } => {
  const trimmed = text.trim();
  if (!/^[[{]/.test(trimmed) || referenceIn(trimmed))
    return { value: text, odd: false };
  let quoted = false;
  let ready = "";
  for (let i = 0; i < trimmed.length; i++) {
    const letter = trimmed[i];
    if (quoted && letter === "\\") {
      ready += letter + (trimmed[++i] ?? "");
      continue;
    }
    if (letter === '"') quoted = !quoted;
    const end = letter === "{" && trimmed[i + 1] === "{" ? trimmed.indexOf("}}", i) : -1;
    const inside = end > 0 ? trimmed.slice(i, end + 2) : "";
    if (!quoted && inside && referenceIn(inside)) {
      ready += JSON.stringify(inside);
      i = end + 1;
    } else ready += letter;
  }
  try {
    return { value: JSON.parse(ready), odd: false };
  } catch {
    return { value: text, odd: true };
  }
};
export const bodyText = (value: unknown) =>
  typeof value === "string" ? value : JSON.stringify(value ?? "", null, 2);

// ---------- times
export const UNITS = { seconds: 1, minutes: 60, hours: 3600 };
export type Unit = keyof typeof UNITS;
/** 5400 seconds are 90 minutes, and 7200 are 2 hours. */
export const inUnit = (seconds: unknown): { count: number | null; unit: Unit } => {
  if (typeof seconds !== "number") return { count: null, unit: "seconds" };
  const unit = (["hours", "minutes"] as const).find(
    (one) => seconds && seconds % UNITS[one] === 0,
  );
  return { count: seconds / UNITS[unit ?? "seconds"], unit: unit ?? "seconds" };
};
