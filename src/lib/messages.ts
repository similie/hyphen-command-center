/** What a message of a device is about, by its topic. As in the API. */
export type MessageKind = "reading" | "heartbeat" | "register" | "other";

const isObject = (value: unknown) => !!value && typeof value === "object";

export const kindOf = (topic: string): MessageKind => {
  if (/\/Post\/(Function|Variable)\/|\/Config\/|\/Get\/Devices/.test(topic))
    return "other";
  if (topic.includes("/Post/Heartbeat")) return "heartbeat";
  if (topic.includes("/Post/Register")) return "register";
  return "reading";
};

/** Null when it isn't JSON. */
export const contentOf = (topic: string, text: string) => {
  const maintenance = topic.includes("/Post/Maintain");
  try {
    const value: unknown = JSON.parse(text);
    return { content: isObject(value) ? value : null, maintenance };
  } catch {
    return { content: null, maintenance };
  }
};

/** "50 days" from the "1203:14:05" of HyphenOS. As it came from anything else. */
export const uptime = (sent: string, locale?: string) => {
  const parts = /^(\d+):(\d\d):(\d\d)$/.exec(sent);
  if (!parts) return sent;
  const [hours, minutes] = [Number(parts[1]), Number(parts[2])];
  const [count, unit] =
    hours >= 48
      ? [Math.floor(hours / 24), "day"]
      : hours
        ? [hours, "hour"]
        : [minutes, "minute"];
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit,
    unitDisplay: "long",
  }).format(count as number);
};

/** A topic on the page of one device, where its identity says nothing new. */
export const shortTopic = (topic: string, identity: string) =>
  topic
    .split("/")
    .filter((part) => part !== identity)
    .join("/") || topic;

type Said = { createdAt?: string | Date };
/** The version that a device said last: it tells when it registers, and in every heartbeat. */
export const versionOf = (
  registration?: Said & { meta?: { version?: unknown } | null },
  heartbeat?: Said & { sys?: { v?: unknown } | null },
) => {
  const at = (said?: Said) => new Date(said?.createdAt ?? 0).getTime();
  const [first, last] = [registration?.meta?.version, heartbeat?.sys?.v];
  return at(registration) > at(heartbeat) ? (first ?? last) : (last ?? first);
};
