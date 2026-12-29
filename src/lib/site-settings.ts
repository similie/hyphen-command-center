import type { SiteConfig } from "./types";

/** The settings of an install as its page shows them. */
export type SiteSettings = {
  siteName: string;
  applicationURL: string;
  applicationApi: string;
  twoFactorAuth: boolean;
  publicSite: boolean;
  defaultRole: number;
  mapSource: string;
  logo: string;
  logoAtNight: string;
};

const GUEST = 1;
const VISITOR = 2;
/** These came with the old look, so they aren't a choice somebody made. */
export const isOwnLogo = (logo?: string | null): logo is string =>
  !!logo && !/^\/(similie-sm|favicon)/.test(logo);

export const settingsOf = (config: SiteConfig): SiteSettings => ({
  siteName: config.siteName ?? "",
  applicationURL: config.applicationURL ?? "",
  applicationApi: config.applicationApi ?? "",
  twoFactorAuth: !!config.twoFactorAuth,
  publicSite: !!config.publicSite,
  // The server never gives more than this to somebody who signs up.
  defaultRole: Math.min(Math.max(config.defaultRole ?? GUEST, GUEST), VISITOR),
  mapSource: config.mapSource ?? "",
  logo: isOwnLogo(config.logos?.nav) ? config.logos.nav : "",
  logoAtNight: isOwnLogo(config.logos?.darkNav) ? config.logos.darkNav : "",
});

/** Only what somebody changed, so that saving can't undo what another admin did. */
export const newValues = (
  config: SiteConfig,
  settings: SiteSettings,
): Partial<SiteConfig> => {
  const before = settingsOf(config);
  const { logo, logoAtNight, ...plain } = settings;
  const changes: Partial<SiteConfig> = Object.fromEntries(
    Object.entries(plain)
      .map(([key, value]) => [key, typeof value === "string" ? value.trim() : value])
      .filter(([key, value]) => value !== before[key as keyof SiteSettings]),
  );
  if (logo.trim() !== before.logo || logoAtNight.trim() !== before.logoAtNight) {
    changes.logos = {
      ...config.logos,
      nav: logo.trim(),
      darkNav: logoAtNight.trim(),
    };
  }
  return changes;
};
