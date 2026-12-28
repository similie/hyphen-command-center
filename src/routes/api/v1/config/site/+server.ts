import {
  CacheKeys,
  createCacheKey,
  UserRoles,
  type PutQueryModel,
  type SiteConfig,
} from "$lib";
import { RedisCache } from "$lib/server";
import { ConfigQuery, UserQuery } from "$lib/server/db/query";
import { error, json, type RequestHandler } from "@sveltejs/kit";

/** What the settings page can change. */
const FIELDS = [
  "siteName",
  "siteDescription",
  "publicSite",
  "twoFactorAuth",
  "defaultLocaleName",
  "defaultTheme",
  "defaultRole",
  "googleMapsKey",
  "applicationURL",
  "applicationApi",
  "apiBaseUrl",
  "logos",
  "location",
  "coordinates",
] as const satisfies (keyof SiteConfig)[];

export const PUT: RequestHandler = async (event) => {
  // These decide who may sign up and where sessions are sent.
  const user = await UserQuery.sessionUser(event);
  if (!user || user.role < UserRoles.ADMIN) {
    throw error(401, "Unauthorized");
  }
  const body = (await event.request.json()) as PutQueryModel<SiteConfig>;
  const current = await event.locals.config();
  if (!current || body?.where?.id !== current.id) {
    throw error(400, "Unknown settings");
  }
  const values = Object.fromEntries(
    FIELDS.filter((field) => body.values?.[field] !== undefined).map(
      (field) => [field, body.values[field]],
    ),
  );
  if (!Object.keys(values).length) {
    throw error(400, "Nothing to change");
  }

  const query = new ConfigQuery();
  const configs = await query.update(values, { id: current.id });

  for (const config of configs) {
    const key = createCacheKey(CacheKeys.SITE_CONFIG, config.key);
    await RedisCache.set(key, config);
  }

  return json(configs);
};
