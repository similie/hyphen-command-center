import type { LatestReading } from "./api/ellipsies/types/device";

/** A message of any device, for the list of the whole fleet. */
export type StreamMessage = {
  id: string;
  topic: string;
  text: string;
  at: number;
  /** Who sent it, as the device calls itself. */
  identity?: string;
};

/** More than anybody reads, and few enough for a page that stays open all day. */
export const MOST_KEPT = 500;

/** Newest first, each message once, and no more than the page can carry. */
export const joined = (newer: StreamMessage[], older: StreamMessage[]) => {
  const seen = new Set<string>();
  const list: StreamMessage[] = [];
  for (const message of [...newer, ...older]) {
    if (seen.has(message.id)) continue;
    seen.add(message.id);
    list.push(message);
    if (list.length === MOST_KEPT) break;
  }
  return list;
};

/** The last message of each device, to start the list with. */
export const startOf = (latest: LatestReading[]): StreamMessage[] =>
  latest
    .flatMap(({ device, message }) =>
      message
        ? [
            {
              id: `last-${device.id}`,
              topic: message.topic,
              text: JSON.stringify(message.content ?? null),
              at: +new Date(message.receivedAt),
              identity: device.identity,
            },
          ]
        : [],
    )
    .sort((a, b) => b.at - a.at);

/** The messages with every word in their topic, their text or what `also` gives. */
export const matching = (
  messages: StreamMessage[],
  words: string,
  also: (message: StreamMessage) => (string | undefined)[],
) => {
  const wanted = words.toLowerCase().split(/\s+/).filter(Boolean);
  if (!wanted.length) return messages;
  return messages.filter((message) => {
    const text = [message.topic, message.text, ...also(message)]
      .join("\n")
      .toLowerCase();
    return wanted.every((word) => text.includes(word));
  });
};
