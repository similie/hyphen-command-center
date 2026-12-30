import { isExpired, seenAt, type Contact } from "../../src/lib/field/bag.ts";

/** A place that only this app on this phone can read. */
export type Safe = {
  get: (name: string) => Promise<string | null>;
  set: (name: string, value: string) => Promise<void>;
  remove: (name: string) => Promise<unknown>;
  clear: () => Promise<void>;
};
type Kept = Contact & { keys: Record<string, string> };
const NAME = "pairing";

const readKept = (text: string): Kept | undefined => {
  try {
    const kept = JSON.parse(text);
    const { keys, syncedAt, seen } = kept;
    const isWhole =
      !!keys &&
      typeof keys === "object" &&
      [syncedAt, seen].every((one) => Number.isFinite(one));
    return isWhole ? kept : undefined;
  } catch {
    return undefined;
  }
};

/**
 * The pairing keys. With one of these somebody can pair with that device, so
 * they are only in the secure storage of the phone. It never holds the private
 * key of a device: Command Center doesn't give that to anybody.
 */
export class Vault {
  private readonly safe: Safe;

  public constructor(safe: Safe) {
    this.safe = safe;
  }

  /** Nothing when there are none, or when it was too long without contact. */
  public async read(now: number): Promise<Kept | undefined> {
    const text = await this.safe.get(NAME);
    if (!text) return undefined;
    const kept = readKept(text);
    // Without a date they would never be forgotten.
    if (!kept || isExpired(kept, now)) {
      await this.wipe();
      return undefined;
    }
    const seen = seenAt(kept, now);
    if (seen !== kept.seen) await this.save({ ...kept, seen });
    return { ...kept, seen };
  }

  public async write(list: { device: string; key: string }[], now: number) {
    const keys = Object.fromEntries(list.map(({ device, key }) => [device, key]));
    const kept = { keys, syncedAt: now, seen: now };
    await this.save(kept);
    return kept;
  }

  private save = (kept: Kept) => this.safe.set(NAME, JSON.stringify(kept));

  /** Not everything there: how this phone signs in is somebody else's. */
  public wipe = () => this.safe.remove(NAME);
}
