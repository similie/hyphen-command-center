/** The pairing code of a device, from the key that Command Center gave us. */

/** Two bytes that say "no company", and then the nonce of the next connection. */
const NO_COMPANY = 0xffff;
const NONCE_BYTES = 8;

/** The nonce in what a device advertises, or nothing if it isn't one of ours. */
export const nonceIn = (company: number, data: Uint8Array) =>
  company === NO_COMPANY && data.length === NONCE_BYTES
    ? data.slice()
    : undefined;

/** Six digits. They work for one connection, because the nonce does. */
export const codeFor = async (bleKey: Uint8Array, nonce: Uint8Array) => {
  const key = await crypto.subtle.importKey(
    "raw",
    bleKey as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, nonce as BufferSource);
  const number = new DataView(digest).getBigUint64(0) % 1_000_000n;
  return String(number).padStart(6, "0");
};

/** What a device calls itself: "Hyphen " and the end of its identity. */
export const nameOf = (identity: string) => `Hyphen ${identity.slice(-6)}`;
