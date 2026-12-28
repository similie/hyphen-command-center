import { and, eq, sql } from "drizzle-orm";
import { ConfigTable, UserConfigTable, UserTable } from "../schema";
import { ModelQuery } from "./model-query";
import type { SiteConfig, SystemConfig, UserConfig, UUID } from "$lib/types";
import { CacheKeys, createCacheKey } from "$lib/utils/cache";
import { RedisCache } from "$lib/server/cache/redis";
import type { Preferences } from "$lib/preferences";
import { emailsIn } from "$lib/problems";

/** The key of this install's settings in the config table. */
export const SITE_KEY = "Similie";

/** The API service reads this to know which website may use it. */
const URL_FOR_API = "command-center-url";
/** And this to know which device problems to put in an email. */
const EMAILS_FOR_API = "problem-emails";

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
      // Nobody may look for months, and the API still has to know.
      await RedisCache.set(EMAILS_FOR_API, emailsIn(config.problemEmails), 366 * day);
    }
  }

  /** Changes only these, also when somebody else changes another one. */
  public async switchEmails(emails: Record<string, boolean>): Promise<SiteConfig> {
    const [config] = await this.db
      .update(ConfigTable)
      .set({
        problemEmails: sql`coalesce(${ConfigTable.problemEmails}, '{}'::jsonb) || ${JSON.stringify(emails)}::jsonb`,
      })
      .where(eq(ConfigTable.key, SITE_KEY))
      .returning();
    if (!config) throw new Error("No default config found");
    await ConfigQuery.remember(config as SiteConfig);
    return config as SiteConfig;
  }

  public async getUserConfig(userId: UUID): Promise<UserConfig> {
    const userConfig = await this.db
      .select()
      .from(UserConfigTable)
      .where(eq(UserConfigTable.userId, userId));
    return userConfig.pop() as unknown as UserConfig;
  }

  /** Changes only these. Of several at once, none gets lost. */
  public async savePreferences(
    userId: UUID,
    chosen: Partial<Preferences>,
  ): Promise<Preferences> {
    const { theme, times, units } = UserConfigTable;
    return this.db.transaction(async (tx) => {
      // There is no record yet for most people, so this makes others wait.
      await tx
        .select({ uid: UserTable.uid })
        .from(UserTable)
        .where(eq(UserTable.uid, userId))
        .for("update");
      const [changed] = await tx
        .update(UserConfigTable)
        .set(chosen)
        .where(eq(UserConfigTable.userId, userId))
        .returning({ theme, times, units });
      const [saved = changed] = changed
        ? []
        : await tx
            .insert(UserConfigTable)
            .values({ ...chosen, userId })
            .returning({ theme, times, units });
      return saved as Preferences;
    });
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
