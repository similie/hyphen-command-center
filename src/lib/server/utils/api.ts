import { PUBLIC_API_URL } from "$env/static/public";
import type { SiteConfig } from "$lib/types";

/** Where this server reaches the API. It always ends with a slash. */
export const apiUrl = (config: SiteConfig | null) => {
  const url =
    process.env.SIBLING_API_URL ||
    config?.applicationApi ||
    PUBLIC_API_URL ||
    "http://localhost:1612/api/v2/";
  return url.endsWith("/") ? url : `${url}/`;
};

const ANSWER_HEADERS = ["content-type", "content-disposition", "cache-control"];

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
  for (const name of ["accept", "content-type"]) {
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
