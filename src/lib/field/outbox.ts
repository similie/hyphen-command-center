import type { Visit, VisitBody } from "./visit.ts";

/** A visit that is still on this phone. */
export type Waiting = {
  body: VisitBody;
  /** The device, for a list without a signal. */
  name: string;
  /** Who made it, and for which Command Center. Nobody else sends it. */
  person: string;
  address: string;
  /** Why the server didn't take it. A person decides what to do with it. */
  refused?: string;
};
/** Status 0 is no answer at all. */
export type Sent = { status: number; data?: Visit; message?: string };

/**
 * Sends the oldest first, because a later height builds on an earlier one. A
 * visit only leaves the phone when the server has said that it has it.
 */
export const sendVisits = async (
  waiting: Waiting[],
  send: (body: VisitBody) => Promise<Sent>,
  { again = false } = {},
) => {
  const left: Waiting[] = [];
  const sent: Visit[] = [];
  let stopped: "offline" | "signIn" | "server" | undefined;
  for (const one of waiting) {
    if (stopped || (one.refused && !again)) {
      left.push(one);
      continue;
    }
    const { status, data, message } = await send(one.body);
    if (status === 200 && data) sent.push(data);
    else if (status === 0) stopped = "offline";
    else if (status === 401) stopped = "signIn";
    else if (status >= 500 || status === 429) stopped = "server";
    else {
      left.push({ ...one, refused: message ?? `${status}` });
      continue;
    }
    if (stopped) left.push(one);
  }
  return { waiting: left, sent, stopped };
};

/** Splits off what somebody else left here, or what is for another install. */
export const ofPerson = (
  waiting: Waiting[],
  { person, address }: Pick<Waiting, "person" | "address">,
) => {
  const isMine = (one: Waiting) =>
    one.person === person && one.address === address;
  return {
    mine: waiting.filter(isMine),
    others: waiting.filter((one) => !isMine(one)),
  };
};
