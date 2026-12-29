// src/lib/RedisCache.ts
import { createClient } from "redis";
const getRedisConfig = () => {
  return process.env.REDIS_CONFIG_URL || "redis://localhost:6379/1";
};

/** A restart of Redis takes a moment. Nobody should look at a blank page for longer. */
const PATIENCE = 3000;

/** Redis can't be reached now. It says nothing about who somebody is. */
export class CacheAway extends Error {
  constructor() {
    super("Redis is away");
  }
}

/**
 * Without somebody who listens, one broken connection to Redis stops the whole
 * service. With it, the client connects again by itself.
 */
export const surviveOutages = (
  client: { on(event: string, heard: (error: Error) => void): unknown },
  name: string,
) => {
  let away = false;
  client.on("error", (error) => {
    if (!away) {
      console.error(`Redis is away (${name}), trying again:`, error.message);
    }
    away = true;
  });
  client.on("ready", () => {
    if (away) console.log(`Redis is back (${name})`);
    away = false;
  });
};

export class RedisCache {
  // Create a Redis client instance.
  private static client = createClient({ url: getRedisConfig() });
  static {
    surviveOutages(this.client, "cache");
  }

  private static missing?: number;

  /** The client, as soon as it is there. One page asks several times, but waits once. */
  private static async ready() {
    while (!this.client.isReady) {
      this.missing ??= Date.now();
      if (Date.now() - this.missing > PATIENCE) throw new CacheAway();
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    this.missing = undefined;
    return this.client;
  }
  private static DEFAULT_EXPIRATION_SECONDS = 900; // 15 minutes

  /**
   * Initializes the Redis client. Call this once on server startup.
   */
  public static async init(): Promise<void> {
    if (this.client.isOpen) {
      return;
    }
    try {
      await this.client.connect();
      console.log("Connected to Redis");
    } catch (err) {
      console.error("Error connecting to Redis:", err);
    }
  }

  /**
   * Caches an object under a specified key.
   * @param key The cache key.
   * @param value The object to cache.
   * @param expirationSeconds Optional expiration time in seconds (defaults to 15 minutes).
   */
  public static async set(
    key: string,
    value: any,
    expirationSeconds?: number,
  ): Promise<void> {
    const exp = expirationSeconds || this.DEFAULT_EXPIRATION_SECONDS;
    const stringValue = JSON.stringify(value);
    const client = await this.ready();
    await client.set(key, stringValue, { EX: exp });
  }

  /**
   * Retrieves a cached object by its key.
   * @param key The cache key.
   * @returns The cached object, or null if not found.
   */
  public static async get<T>(key: string): Promise<T | null> {
    const client = await this.ready();
    const data = await client.get(key);
    if (data) {
      try {
        return JSON.parse(data);
      } catch (err) {
        console.error("Error parsing cached data:", err);
        return data as unknown as T | null;
      }
    }
    return null;
  }

  /**
   * Adds to a counter that starts at 0 and disappears after `seconds`.
   * @returns The new count.
   */
  public static async add(
    key: string,
    amount: number,
    seconds: number,
  ): Promise<number> {
    const client = await this.ready();
    const [, count] = await client
      .multi()
      .set(key, 0, { EX: seconds, NX: true })
      .incrBy(key, amount)
      .exec();
    return Number(count);
  }

  /**
   * Deletes a cache entry.
   * @param key The cache key.
   */
  public static async del(key: string): Promise<void> {
    const client = await this.ready();
    await client.del(key);
  }
}
