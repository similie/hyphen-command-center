import {
  UserRoles,
  type PutQueryModel,
  type SiteConfig,
} from "$lib";
import { readBody } from "$lib/server";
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
  "mapSource",
  "applicationURL",
  "applicationApi",
  "apiBaseUrl",
  "logos",
  "location",
  "coordinates",
] as const satisfies (keyof SiteConfig)[];

const isAddress = (value: string) => {
  const url = URL.canParse(value) && new URL(value);
  return url && /^https?:$/.test(url.protocol) && value.length <= 512;
};

export const PUT: RequestHandler = async (event) => {
  const body = (await readBody(event)) as PutQueryModel<SiteConfig> | undefined;
  // These decide who may sign up and where sessions are sent.
  const user = await UserQuery.sessionUser(event);
  if (!user || user.role < UserRoles.ADMIN) {
    throw error(401, "Unauthorized");
  }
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

  if ("mapSource" in values) {
    const address = String(values.mapSource ?? "").trim();
    if (address && !isAddress(address)) {
      throw error(400, "Nothing was saved. The map source must be a web address.");
    }
    values.mapSource = address;
  }

  const query = new ConfigQuery();
  const configs = await query.update(values, { id: current.id });

  for (const config of configs) {
    await ConfigQuery.remember(config);
  }

  return json(configs);
};
