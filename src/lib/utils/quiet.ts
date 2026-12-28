type Heard = {
  lastTouched?: string | Date | null;
  /** Minutes this kind of device may be quiet and still count as online. */
  limit: number;
};

/** Fewer than this can go quiet at the same moment by chance. */
const TOGETHER = 3;

/**
 * When the last message came, if every device is quiet and several of them
 * stopped together. That is usually the message broker, not the devices.
 */
export const quietSince = (devices: Heard[], now = Date.now()) => {
  const heard = devices
    .filter(({ lastTouched }) => lastTouched)
    .map(({ lastTouched, limit }) => ({
      at: +new Date(lastTouched!),
      limit: limit * 60_000,
    }));
  const last = Math.max(...heard.map(({ at }) => at));
  const allQuiet = heard.every(({ at, limit }) => now - at >= limit);
  const stoppedTogether = heard.filter(({ at, limit }) => last - at < limit);
  return allQuiet && stoppedTogether.length >= TOGETHER ? last : null;
};
