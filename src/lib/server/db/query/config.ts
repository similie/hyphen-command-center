import { and, eq } from "drizzle-orm";
import { ConfigTable, UserConfigTable } from "../schema";
import { ModelQuery } from "./model-query";
import type { SiteConfig, SystemConfig, UserConfig, UUID } from "$lib/types";
import { CacheKeys, createCacheKey } from "$lib/utils/cache";
import { RedisCache } from "$lib/server/cache/redis";

/** The key of this install's settings in the config table. */
export const SITE_KEY = "Similie";

/** The API service reads this to know which website may use it. */
const URL_FOR_API = "command-center-url";

export class ConfigQuery extends ModelQuery<SiteConfig> {
  constructor() {
    super(ConfigTable);
  }

  /** Keeps settings at hand for a while, after reading or changing them. */
  public static async remember(config: SiteConfig) {
    const key = createCacheKey(CacheKeys.SITE_CONFIG, config.key);
    await RedisCache.set(key, config);
    if (config.key === SITE_KEY) {
      const day = 24 * 60 * 60;
      await RedisCache.set(URL_FOR_API, config.applicationURL, day);
    }
  }

  public async getUserConfig(userId: UUID): Promise<UserConfig> {
    const userConfig = await this.db
      .select()
      .from(UserConfigTable)
      .where(eq(UserConfigTable.userId, userId));
    return userConfig.pop() as unknown as UserConfig;
  }

  public async getSystemConfig(
    userId: UUID,
    key = "default",
  ): Promise<SystemConfig> {
    const site = await this.getSiteConfig(key);
    const user = await this.getUserConfig(userId);
    return {
      site,
      user,
    };
  }

  public async getSiteConfig(key = "default"): Promise<SiteConfig> {
    const results = await this.select().where(and(eq(ConfigTable.key, key)));
    const site = results.pop();
    if (!site) {
      throw new Error("No default config found");
    }
    return site as SiteConfig;
  }
}
