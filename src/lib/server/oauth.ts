import type { SiteConfig } from "$lib/types";
import { json, type RequestEvent } from "@sveltejs/kit";
import { createHash } from "node:crypto";
import { siteUrl } from "./utils/http";

/**
 * The rules of OAuth 2.1 for programs that agents run in, as the Model Context
 * Protocol wants them: a person lets the program in here, and it gets access
 * that runs out after an hour and that it can renew by itself.
 */

/** What a program hears, in the words that every program knows. */
export class OAuthError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/**
 * How programs know this install. It is the address in Settings, because a
 * server behind a proxy doesn't see the one that people use.
 */
export const issuerOf = (event: RequestEvent, config: SiteConfig | null) => {
  const url = config ? siteUrl(event, config) : "";
  return URL.canParse(url) ? new URL(url).origin : null;
};
export const resourceOf = (issuer: string) => `${issuer}/mcp`;

export const WHERE_TO_LOOK = "/.well-known/oauth-protected-resource/mcp";

const HOW_TO_PROVE = ["none", "client_secret_basic", "client_secret_post"];
/** What programs read before anything else, by address. */
export const metadata = (issuer: string): Record<string, object> => {
  const resource = {
    resource: resourceOf(issuer),
    resource_name: "Hyphen",
    authorization_servers: [issuer],
    bearer_methods_supported: ["header"],
  };
  return {
    "oauth-protected-resource": resource,
    "oauth-protected-resource/mcp": resource,
    "oauth-authorization-server": {
      issuer,
      authorization_endpoint: `${issuer}/oauth/authorize`,
      token_endpoint: `${issuer}/oauth/token`,
      registration_endpoint: `${issuer}/oauth/register`,
      revocation_endpoint: `${issuer}/oauth/revoke`,
      response_types_supported: ["code"],
      response_modes_supported: ["query"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: HOW_TO_PROVE,
      revocation_endpoint_auth_methods_supported: HOW_TO_PROVE,
      authorization_response_iss_parameter_supported: true,
    },
  };
};

const THIS_COMPUTER = ["localhost", "127.0.0.1", "[::1]"];
export const isThisComputer = (address: string) =>
  THIS_COMPUTER.includes(new URL(address).hostname);

/** Where a person may be sent back to: a secure address, or their own computer. */
export const isAddress = (value: unknown): value is string => {
  if (typeof value !== "string" || value.length > 1000) return false;
  if (!URL.canParse(value) || value.includes("#")) return false;
  const { protocol, username, password } = new URL(value);
  if (username || password) return false;
  return protocol === "https:" || (protocol === "http:" && isThisComputer(value));
};

const withoutPort = (address: string) => {
  const url = new URL(address);
  url.port = "";
  return url.href;
};
/** On someone's own computer a program takes whatever port is free. */
export const isSameAddress = (known: string, asked: string) =>
  known === asked ||
  (known.startsWith("http:") &&
    asked.startsWith("http:") &&
    withoutPort(known) === withoutPort(asked));

export const backTo = (address: string, values: Record<string, string | null>) => {
  const url = new URL(address);
  for (const [name, value] of Object.entries(values)) {
    if (value !== null) url.searchParams.append(name, value);
  }
  return url.href;
};

/** Only the program that asked can have made this. */
export const isProof = (verifier: string, challenge: string) =>
  /^[\w.~-]{43,128}$/.test(verifier) &&
  createHash("sha256").update(verifier).digest("base64url") === challenge;

/** What a program sent as a form. Nothing may be in it twice. */
export const readForm = async ({ request }: RequestEvent) => {
  const type = request.headers.get("content-type") ?? "";
  if (!/^application\/x-www-form-urlencoded\b/i.test(type)) {
    throw new OAuthError("invalid_request", "Send this as a form");
  }
  const said = new URLSearchParams(await request.text());
  const names = [...said.keys()];
  if (new Set(names).size !== names.length) {
    throw new OAuthError("invalid_request", "Something is in it twice");
  }
  return Object.fromEntries(said) as Record<string, string | undefined>;
};

const PRIVATE = { "cache-control": "no-store", pragma: "no-cache" };
/** Answers a program, also when something is wrong. */
export const answerProgram = async (work: () => Promise<object>, status = 200) => {
  try {
    return json(await work(), { status, headers: PRIVATE });
  } catch (error) {
    if (!(error instanceof OAuthError)) {
      console.error("A program that wants in got no answer:", error);
      return json(
        { error: "server_error", error_description: "Try again in a moment" },
        { status: 500, headers: PRIVATE },
      );
    }
    const { code, message, status } = error;
    return json(
      { error: code, error_description: message },
      {
        status,
        headers: {
          ...PRIVATE,
          ...(status === 401 && { "www-authenticate": 'Basic realm="Hyphen"' }),
        },
      },
    );
  }
};
