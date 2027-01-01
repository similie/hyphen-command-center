import {
  CacheKeys,
  createCacheKey,
  type SiteConfig,
  type SiteRoutingModel,
  type UUID,
} from "$lib";
import {
  UserQuery,
  ConfigQuery,
  noteSeen,
  SiteRoutingQuery,
  SITE_KEY,
} from "$lib/server/db/query";
import { json, type HandleServerError } from "@sveltejs/kit";
import { randomBytes } from "node:crypto";
import { RedisCache } from "$lib/server/cache";
import { JobsManager } from "$lib/server/cache/jobs";
import { bootstrap } from "$lib/server/db/bootstrap";
RedisCache.init().catch(console.error);

const TRY_AGAIN = 10_000;
/**
 * A new install gets its tables and settings, and background work starts with
 * the server. It used to wait for the first visitor, and an email about a silent
 * device can't wait for one. After a power cut the database can be later than
 * this service, so it keeps trying.
 */
const startWork = async (first = true) => {
  try {
    await bootstrap();
    const config = await new ConfigQuery().getSiteConfig(SITE_KEY);
    await ConfigQuery.remember(config);
    JobsManager.start(config);
  } catch (e: any) {
    if (first) {
      const { message } = e.cause ?? e;
      console.warn("Waiting for the database, trying again:", message);
    }
    setTimeout(startWork, TRY_AGAIN, false).unref();
  }
};
export const init = () => {
  startWork();
};

/** What Postgres answers when a table is older than this version. */
const UNKNOWN_COLUMN = "42703";

/**
 * Browsers say which site a request comes from. Another site may link to us,
 * but only our own pages may change something.
 */
const isFromAnotherSite = ({ method, headers }: Request) =>
  !["GET", "HEAD", "OPTIONS"].includes(method) &&
  ["cross-site", "same-site"].includes(headers.get("sec-fetch-site") ?? "");

/** The page of a device for people without an account. It isn't about Command Center. */
const PUBLIC = "/public/";
const ABOUT_US = /<!-- about Command Center -->[\s\S]*<!-- \/about Command Center -->/;

export async function handle({ event, resolve }) {
  if (isFromAnotherSite(event.request)) {
    return json({ message: "Forbidden" }, { status: 403 });
  }
  event.locals.auth = async () => {
    const session = await UserQuery.readSession(event);
    if (!session) {
      return null;
    }
    noteSeen(session.uid);
    /**
     * If we have activity before the session expires then renew the session
     */
    const uQuery = new UserQuery();
    return uQuery.isTokenExpiring(session)
      ? uQuery.renewSession(event, session)
      : session;
  };
  const cQuery = new ConfigQuery();
  event.locals.config = async () => {
    // Which settings apply decides who may sign up and whether a code is
    // needed, so it is never taken from the request.
    try {
      const key = createCacheKey(CacheKeys.SITE_CONFIG, SITE_KEY);
      // Without Redis the settings come from the database.
      const cachedConfig = await RedisCache.get<SiteConfig>(key).catch(() => null);
      if (cachedConfig) {
        JobsManager.start(cachedConfig);
        return cachedConfig;
      }
      const config = await cQuery.getSiteConfig(SITE_KEY);

      if (config) {
        await ConfigQuery.remember(config).catch((e) =>
          console.warn("The settings were not kept in Redis:", e.message),
        );
        JobsManager.start(config);
      }
      return config;
    } catch (e: any) {
      console.error("Failed to get site config", e.message);
      const { code } = e.cause ?? e;
      if (code === UNKNOWN_COLUMN) {
        console.error(
          "The database needs an update. Make a backup, then run: npm run migrate",
        );
      }
    }
    return null;
  };

  event.locals.userConfig = (userId: UUID) => cQuery.getUserConfig(userId);
  const srQuery = new SiteRoutingQuery();
  event.locals.publicPaths = async (
    config: SiteConfig,
  ): Promise<SiteRoutingModel[]> => {
    try {
      const key = createCacheKey(CacheKeys.PUBLIC_ROUTES, config.id);
      const siteRoutingModels = await RedisCache.get<SiteRoutingModel[]>(
        key,
      ).catch(() => null);
      if (siteRoutingModels) {
        return siteRoutingModels;
      }

      const publicRoutes =
        (await srQuery.publicRoutes(config)) || ([] as SiteRoutingModel[]);
      RedisCache.set(key, publicRoutes).catch(() => {});
      return publicRoutes;
    } catch (e: any) {
      console.error("Failed to get site path values", e.message);
    }
    return [];
  };

  // The scripts a page needs are listed in the page. SvelteKit puts them in one
  // long header, and proxies such as NGINX refuse a page with more than 4 KB.
  const scripts: string[] = [];
  const open = event.url.pathname.startsWith(PUBLIC);
  const response = await resolve(event, {
    preload: ({ type, path }) => {
      if (type === "js") scripts.push(path);
      return false;
    },
    transformPageChunk: ({ html }) =>
      (open ? html.replace(ABOUT_US, "") : html).replace(
        "</head>",
        () => `${scripts.map((path) => `<link rel="modulepreload" href="${path}">`).join("")}</head>`,
      ),
  });
  if (open) {
    // The address is the key to the page, so it isn't for a list or for another site.
    response.headers.set("x-robots-tag", "noindex, nofollow");
    response.headers.set("referrer-policy", "no-referrer");
  }
  return response;
}

/**
 * For errors nobody expected. The page shows a short reference, and the log
 * has the same one next to what went wrong.
 */
export const handleError: HandleServerError = ({
  error,
  event,
  status,
  message,
}) => {
  if (status === 404) {
    return { message };
  }
  const reference = randomBytes(4)
    .toString("hex")
    .toUpperCase()
    .replace(/^.{4}/, "$&-");
  // The route and not the address, which can have a link's secret in it.
  const where = `${event.request.method} ${event.route.id ?? "no route"}`;
  console.error(`Reference ${reference}, ${where}:`, error);
  return event.route.id?.startsWith("/api/")
    ? { message }
    : { message: `Reference ${reference}`, reference };
};
