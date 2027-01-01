import type { RequestEvent } from "@sveltejs/kit";
import { signPageCall } from "./session-token";
import { apiUrl, callApi } from "./utils/api";

const KEY = /^[a-z0-9]{16}$/;
const ASKED = ["reading", "range", "on"];

/** Asks the API about one public page. The key isn't in the address, so it stays out of the logs. */
export const askPage = async (
  event: RequestEvent,
  what: "shown" | "history",
  keep: string,
): Promise<Response> => {
  const key = event.params.key ?? "";
  if (!KEY.test(key)) return Response.json({ message: "Not Found" }, { status: 404 });
  const query = new URLSearchParams();
  for (const name of ASKED) {
    const value = event.url.searchParams.get(name);
    if (what === "history" && value) query.set(name, value);
  }
  const answer = await callApi(new Request(event.url), {
    base: apiUrl(await event.locals.config()),
    path: `publicpages/${what}?${query}`,
    session: signPageCall(key),
  });
  // Only for the phone of who asked: once the page is closed, nobody in between still has it.
  answer.headers.set("cache-control", answer.ok ? `private, ${keep}` : "no-store");
  return answer;
};
