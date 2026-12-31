import type { SiteConfig } from "$lib/types";
import { apiUrl, callApi } from "./utils/api";

/**
 * Cancels what these agents or apps still have waiting for a device, as the
 * person of this session. Their keys are checked here, so they get nothing new
 * anyway.
 */
export const keepBack = async (
  config: SiteConfig | null,
  session: string,
  all: string[],
  what: "agents" | "apps" = "agents",
) => {
  const base = apiUrl(config);
  for (const uid of all) {
    const request = new Request(base, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    const { ok, status } = await callApi(request, {
      base,
      path: `${what}/${uid}/orders`,
      session,
    });
    if (!ok) console.error(`The orders of one of the ${what} were not canceled: ${status}`);
  }
};
