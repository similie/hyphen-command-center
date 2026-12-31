import type { AppRight } from "./types";

/** What an app may do, the least first. */
export const APP_RIGHTS: AppRight[] = ["read", "run"];
/** On one install. */
export const MOST_APPS = 100;
/** Where they come in, after the address of Command Center. The API has the same version. */
export const APPS_PATH = "/api/apps/v1";
