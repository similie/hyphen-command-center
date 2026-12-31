import { PUBLIC_API_URL } from "$env/static/public";
import { AUTHENTICATION_TOKEN_COOKIE } from "$lib/api/base";
import type { SiteConfig } from "$lib/types";
import type { RequestEvent } from "@sveltejs/kit";

/** Where this server reaches the API. It always ends with a slash. */
export const apiUrl = (config: SiteConfig | null) => {
  const url =
    process.env.SIBLING_API_URL ||
    config?.applicationApi ||
    PUBLIC_API_URL ||
    "http://localhost:1612/api/v2/";
  return url.endsWith("/") ? url : `${url}/`;
};

const PREFIX = "/api/v2/";

/** Reads something from the API as the person of this request, for a page. */
export const readApi = async (event: RequestEvent, path: string) => {
  const answer = await callApi(new Request(event.url), {
    base: apiUrl(await event.locals.config()),
    path,
    session: event.cookies.get(AUTHENTICATION_TOKEN_COOKIE) ?? "",
  });
  if ([204, 404].includes(answer.status)) return null;
  if (!answer.ok) throw new Error(`The API answered ${answer.status}`);
  return answer.json();
};

/** One address can be written in several ways, such as in capitals. */
const isUpdate = (path: string) => {
  try {
    return /^\/*devices\/+ota\/*$/i.test(decodeURIComponent(path));
  } catch {
    return false;
  }
};

/** Passes a call from a page on. Only the server knows some of what it says. */
export const passToApi = async (event: RequestEvent) => {
  const config = await event.locals.config();
  const { pathname, search } = event.url;
  const path = pathname.slice(PREFIX.length);
  let { request } = event;
  if (request.method === "POST" && isUpdate(path)) {
    const order = await request.json().catch(() => null);
    if (!order || typeof order !== "object" || Array.isArray(order)) {
      return Response.json({ message: "Choose a device" }, { status: 400 });
    }
    // Where the device downloads from, with a key. Never what a page says.
    const body = JSON.stringify({ ...order, host: config?.applicationApi });
    request = new Request(request, { body });
  }
  return callApi(request, {
    base: apiUrl(config),
    path: path + search,
    session: event.cookies.get(AUTHENTICATION_TOKEN_COOKIE) ?? "",
  });
};

/** What the API may know about a call. The last three are about a question of an agent. */
const CALL_HEADERS = [
  "accept",
  "content-type",
  "mcp-protocol-version",
  "mcp-method",
  "mcp-name",
];
const ANSWER_HEADERS = ["content-type", "content-disposition", "cache-control", "retry-after"];

/** Passes a call from a page on to the API, as the person of this session. */
export const callApi = async (
  request: Request,
  { base, path, session }: { base: string; path: string; session: string },
): Promise<Response> => {
  const url = URL.canParse(base + path) ? new URL(base + path).href : "";
  if (!url.startsWith(new URL(base).href)) {
    return Response.json({ message: "Not Found" }, { status: 404 });
  }

  const headers = new Headers({ authentication: `Bearer ${session}` });
  for (const name of CALL_HEADERS) {
    const value = request.headers.get(name);
    if (value) {
      headers.set(name, value);
    }
  }
  const hasBody = !["GET", "HEAD"].includes(request.method);
  let answer: Response;
  try {
    answer = await fetch(url, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      signal: request.signal,
      // The session is for this address only.
      redirect: "error",
    });
  } catch (e: any) {
    if (!request.signal.aborted) {
      console.error(
        `The API can't be reached at ${base} (${e.cause?.message ?? e.message}). If the address is wrong, correct SIBLING_API_URL.`,
      );
    }
    return Response.json(
      { message: "The API can't be reached" },
      { status: 502 },
    );
  }

  const send = new Headers({
    // Whatever the API sends, a browser never runs it as one of our pages.
    "content-security-policy": "default-src 'none'; sandbox",
    "x-content-type-options": "nosniff",
  });
  for (const name of ANSWER_HEADERS) {
    const value = answer.headers.get(name);
    if (value) {
      send.set(name, value);
    }
  }
  if (send.get("content-type")?.startsWith("text/event-stream")) {
    // Compressing would hold the lines back until the end.
    send.set("content-encoding", "identity");
  }
  return new Response(answer.body, {
    status: answer.status,
    statusText: answer.statusText,
    headers: send,
  });
};
