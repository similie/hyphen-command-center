/** Long enough to look at the wiring, and too short to find a lost phone. */
const AWAY = 5 * 60_000;

/** A clock that went back says nothing about how long it was. */
export const isAwayTooLong = (leftAt: number | undefined, now: number) =>
  leftAt !== undefined && (now < leftAt || now - leftAt >= AWAY);
