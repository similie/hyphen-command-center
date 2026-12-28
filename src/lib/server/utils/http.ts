import type { SiteConfig } from "$lib/types";
import { error, type RequestEvent, redirect } from "@sveltejs/kit";
import { Agent } from "https";

export const SendRedirect = (
  location: string,
  searchParams?: Record<string, string>,
) => {
  throw redirect(
    302,
    `${location}${searchParams ? "?" + new URLSearchParams(searchParams) : ""}`,
  );
};

const isLocal = (url: string) =>
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(url);

/**
 * The public address for links in emails. It comes from the site settings,
 * because whoever sends a request can choose the address it appears to use.
 */
export const siteUrl = (event: RequestEvent, config: SiteConfig) => {
  if (isLocal(config.applicationURL) && !isLocal(event.url.origin)) {
    console.warn(
      `Links in emails point to ${config.applicationURL}. Set the Application URL under Settings.`,
    );
  }
  return config.applicationURL;
};

/**
 * The JSON in a request. Read it before looking at the session: a request can
 * take a long time to arrive, and by then the session may have been ended.
 */
export const readBody = async (event: RequestEvent): Promise<any> => {
  try {
    return await event.request.json();
  } catch {
    return undefined;
  }
};

export const SendJson = (data: any) => {
  return new Response(JSON.stringify(data), {
    headers: {
      "Content-Type": "application/json",
    },
  });
};

export const SendJsonError = (status: number, errorMessage: any): Response => {
  return error(status, JSON.stringify({ error: errorMessage }));
};

export const certificateDodgingAgent = (config: SiteConfig) => {
  if (config.applicationApi.startsWith("http://")) {
    return false;
  }
  return new Agent({
    rejectUnauthorized: false,
  });
};
