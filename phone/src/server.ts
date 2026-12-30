import { Capacitor, CapacitorCookies, CapacitorHttp } from "@capacitor/core";

/** Status 0 is no answer at all. */
export type Answer<T> = { status: number; data?: T; message?: string };
export type Request = { method?: string; body?: unknown; wait?: number };

const read = <T>(status: number, body: unknown): Answer<T> => {
  let data = body;
  if (typeof body === "string") {
    try {
      data = JSON.parse(body);
    } catch {
      // A page instead of an answer, such as from a hotel's WiFi.
      return { status: status === 200 ? 0 : status };
    }
  }
  const { message } = (data ?? {}) as { message?: unknown };
  return {
    status,
    data: data as T,
    ...(typeof message === "string" && { message }),
  };
};

/**
 * Asks a Command Center. On a phone this goes past the web view, which would
 * keep the session apart per site. The phone holds the session cookie itself.
 */
export const call = async <T>(
  address: string,
  path: string,
  { method = "GET", body, wait = 20_000 }: Request = {},
): Promise<Answer<T>> => {
  const headers: Record<string, string> = { accept: "application/json" };
  if (body) headers["content-type"] = "application/json";
  try {
    if (!Capacitor.isNativePlatform()) {
      const answer = await fetch(path, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(wait),
      });
      return read<T>(answer.status, await answer.text());
    }
    const { status, data } = await CapacitorHttp.request({
      url: address + path,
      method,
      headers,
      data: body,
      connectTimeout: 10_000,
      readTimeout: wait,
      // Somewhere else is not where somebody meant to send their password.
      disableRedirects: true,
    });
    return read<T>(status, data);
  } catch {
    return { status: 0 };
  }
};

/** Also when there is no signal to tell the server. */
export const forgetSession = async () => {
  if (Capacitor.isNativePlatform()) await CapacitorCookies.clearAllCookies();
};
