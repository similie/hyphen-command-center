import type { Theme, Times, Units } from "$lib/preferences";
import type { BaseModel, UUID } from "./base-model";

export interface SiteConfig extends BaseModel {
  siteName: string;
  key: string;
  siteDescription: string;
  defaultTheme: string;
  defaultLocale: string;
  defaultLocaleName: string;
  apiBaseUrl: string;
  applicationApi: string;
  defaultRole: number;
  publicSite: boolean;
  logos: Record<string, string>;
  location?: string;
  coordinates?: Record<string, string>;
  googleMapsKey?: string;
  /** A map in the OpenMapTiles format. Empty for the usual one. */
  mapSource?: string | null;
  /** Which device problems are emailed, by kind. What isn't here is as usual. */
  problemEmails?: Record<string, boolean>;
  applicationURL: string;
  twoFactorAuth: boolean;
}

export interface UserConfig extends BaseModel {
  userId: number;
  avatar: string;
  theme: Theme | null;
  times: Times | null;
  units: Units | null;
  locale: string;
  localeName: string;
}

export interface SystemConfig {
  site: SiteConfig;
  user: UserConfig;
}
