import type { SiteConfig } from "$lib/types";
import { apiUrl, callApi } from "./utils/api";

/**
 * Cancels what these agents still have waiting for a device, as the person of
 * this session. Their keys are checked here, so they get nothing new anyway.
 */
export const keepBack = async (
  config: SiteConfig | null,
  session: string,
  agents: string[],
) => {
  const base = apiUrl(config);
  for (const uid of agents) {
    const request = new Request(base, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    const { ok, status } = await callApi(request, {
      base,
      path: `agents/${uid}/orders`,
      session,
    });
    if (!ok) console.error(`The orders of an agent were not canceled: ${status}`);
  }
};
