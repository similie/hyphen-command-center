import type { RequestEvent } from "@sveltejs/kit";
import { createHash } from "node:crypto";
import { BlockList, isIP } from "node:net";
import { RedisCache } from "$lib/server/cache/redis";

/**
 * How often something may be tried, per account and per address. An office can
 * share one address, so that number is high.
 */
const LIMITS = {
  "sign-in": { account: 20, address: 100, minutes: 15 },
  code: { account: 10, address: 100, minutes: 60 },
  "send-code": { account: 10, address: 100, minutes: 60 },
  "sign-up": { account: 5, address: 100, minutes: 60 },
  reset: { account: 5, address: 100, minutes: 60 },
  // Programs that ask for a client ID. All of them together count as one account.
  register: { account: 200, address: 30, minutes: 60 },
};
type Action = keyof typeof LIMITS;
type Kind = "account" | "address";

const local = new BlockList();
for (const [address, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
] as const) {
  local.addSubnet(address, bits);
}
for (const [address, bits] of [
  ["::", 127],
  ["fc00::", 7],
  ["fe80::", 10],
] as const) {
  local.addSubnet(address, bits, "ipv6");
}

/**
 * The public address a request came from. Every proxy adds the address it saw
 * at the end, so the last public one can't be made up by the sender. Without
 * one, everybody would seem to share the proxy's address, so there is none.
 */
export const publicAddress = (event: RequestEvent) => {
  const forwarded = event.request.headers.get("x-forwarded-for") ?? "";
  const chain = [...forwarded.split(","), event.getClientAddress()];
  return chain
    .map((address) => address.trim().replace(/^::ffff:(?=\d+\.)/i, ""))
    .findLast((address) => {
      const version = isIP(address);
      return version && !local.check(address, version === 6 ? "ipv6" : "ipv4");
    });
};

const keysFor = (event: RequestEvent, action: Action, account?: string) => {
  // Whatever someone types as a name can be long or strange.
  const name =
    account && account.length > 150
      ? createHash("sha256").update(account).digest("hex")
      : account;
  const named: [Kind, string | undefined][] = [
    ["address", publicAddress(event)],
    ["account", name],
  ];
  return named
    .filter(([, value]) => value)
    .map(([kind, value]) => ({ kind, key: `tries:${action}:${kind}:${value}` }));
};

/** Counts one try. Says which limit it went over, if any. */
export const countTry = async (
  event: RequestEvent,
  action: Action,
  account?: string,
): Promise<Kind | null> => {
  const limit = LIMITS[action];
  let over: Kind | null = null;
  for (const { kind, key } of keysFor(event, action, account)) {
    const tries = await RedisCache.add(key, 1, limit.minutes * 60);
    if (tries > limit[kind]) {
      over ??= kind;
    }
  }
  return over;
};

/** Takes the last try back, for when it turned out to be right. */
export const uncountTry = async (
  event: RequestEvent,
  action: Action,
  account?: string,
) => {
  for (const { kind, key } of keysFor(event, action, account)) {
    if (kind === "account") {
      await RedisCache.del(key);
    } else {
      await RedisCache.add(key, -1, LIMITS[action].minutes * 60);
    }
  }
};
