/** Where a phone may talk to without a lock, and only in a development build. */
const LOCAL = ["localhost", "127.0.0.1", "10.0.2.2"];

/**
 * The address of a Command Center, from what somebody typed. Passwords and
 * pairing keys go over it, so it always has to be a secure one.
 */
export const readAddress = (typed: string, allowLocal = false) => {
  const text = typed.trim();
  if (!text || /\s/.test(text)) return undefined;
  const isLocal = (host: string) => allowLocal && LOCAL.includes(host);
  const bare = !/^[a-z][a-z0-9+.-]*:\/\//i.test(text);
  let url: URL;
  try {
    url = new URL(bare ? `https://${text}` : text);
    if (bare && isLocal(url.hostname)) url = new URL(`http://${text}`);
  } catch {
    return undefined;
  }
  if (url.username || url.password) return undefined;
  if (!url.hostname.includes(".") && !isLocal(url.hostname)) return undefined;
  if (url.protocol === "https:") return url.origin;
  return url.protocol === "http:" && isLocal(url.hostname)
    ? url.origin
    : undefined;
};
