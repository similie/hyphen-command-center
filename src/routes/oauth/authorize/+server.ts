import type { RequestHandler } from "@sveltejs/kit";

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (one) => `&#${one.charCodeAt(0)};`);

/**
 * A program sends a person here from its own website. Browsers don't say who is
 * signed in on the way from another site, so this goes on by itself, and then
 * they do.
 */
export const GET: RequestHandler = ({ url }) => {
  const next = escape(`/oauth/approve${url.search}`);
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><meta http-equiv="refresh" content="0;url=${next}"><title>Hyphen</title></head><body><p><a href="${next}">Go on to Hyphen</a></p></body></html>`,
    {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
        "referrer-policy": "no-referrer",
      },
    },
  );
};
