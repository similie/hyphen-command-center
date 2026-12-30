/**
 * Turns a page address from the URL into one that is safe to open: a page on
 * this site, never a script or another website. Returns null for anything else.
 */
export const localTarget = (
  value: string | null | undefined,
  origin: string,
): string | null => {
  if (!value) {
    return null;
  }
  try {
    const target = new URL(value, origin);
    const web = ["http:", "https:"].includes(target.protocol);
    return web && target.origin === origin ? target.href : null;
  } catch {
    return null;
  }
};

/** The page that somebody wanted when they had to sign in first. */
export const afterSignIn = (url: URL) =>
  localTarget(url.searchParams.get("next"), url.origin) ?? "/";
