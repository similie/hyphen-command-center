import { get, writable } from "svelte/store";
import { siteUser } from "./user";

const TAP = "/api/v1/users/tap";
const RETRY_SECONDS = 15;
const LOOK_EVERY = 60_000;
const NO_ANSWER_AFTER = 8_000;
/** Long enough for the answer to a password change, which replaces the session. */
const ASK_AGAIN_AFTER = 1_500;

export type Outage = {
  /** When the last answer came. */
  since: number;
  /** This device has no network at all. Otherwise only Command Center is missing. */
  offline: boolean;
  /** Seconds until the next try. */
  retryIn: number;
};
/** Set while nothing gets through to Command Center. */
export const outage = writable<Outage | null>(null);

/**
 * Above zero when the session ended while someone was at work. It goes up
 * every time they run into it, and back to zero when they signed in again.
 */
export const sessionEnded = writable(0);

/**
 * Goes up when the connection returns, or the person after their session ended.
 * Lists load again then, because they missed messages.
 */
export const returned = writable(0);

type Answer = "fine" | "signed out" | "nothing";

const ask = async (): Promise<Answer> => {
  try {
    const response = await fetch(TAP, {
      cache: "no-store",
      signal: AbortSignal.timeout(NO_ANSWER_AFTER),
    });
    // These come from a proxy in front of a Command Center that is down.
    if ([502, 503, 504].includes(response.status)) return "nothing";
    if (!response.ok) return "fine";
    return (await response.json()).ok ? "fine" : "signed out";
  } catch {
    return "nothing";
  }
};

let countdown: ReturnType<typeof setInterval> | undefined;

export const loseConnection = (offline = !navigator.onLine) => {
  outage.update((old) => ({
    since: old?.since ?? Date.now(),
    offline,
    retryIn: RETRY_SECONDS,
  }));
  clearInterval(countdown);
  countdown = setInterval(() => {
    outage.update((old) => old && { ...old, retryIn: old.retryIn - 1 });
    if (get(outage)?.retryIn) return;
    clearInterval(countdown);
    checkConnection();
  }, 1000);
};

const find = () => {
  if (!get(outage)) return;
  clearInterval(countdown);
  outage.set(null);
  returned.update((times) => times + 1);
};

const look = async () => {
  let answer = await ask();
  if (answer === "signed out" && get(siteUser) && !get(sessionEnded)) {
    await new Promise((resolve) => setTimeout(resolve, ASK_AGAIN_AFTER));
    answer = await ask();
  }
  if (answer === "nothing") loseConnection();
  else find();
  if (answer === "signed out" && get(siteUser) && !get(sessionEnded)) {
    sessionEnded.set(1);
  }
  return answer;
};

let looking: Promise<Answer> | undefined;
/** Finds out whether Command Center answers, and still knows this person. */
export const checkConnection = () =>
  (looking ??= look().finally(() => (looking = undefined)));

/** Keeps an eye on the connection while a page is open. Gives back how to stop. */
export const watchConnection = () => {
  const check = () => void checkConnection();
  const wake = () => document.hidden || check();
  const timer = setInterval(() => get(outage) || check(), LOOK_EVERY);
  window.addEventListener("offline", check);
  window.addEventListener("online", check);
  document.addEventListener("visibilitychange", wake);
  return () => {
    clearInterval(timer);
    window.removeEventListener("offline", check);
    window.removeEventListener("online", check);
    document.removeEventListener("visibilitychange", wake);
  };
};

/** They signed in again, and go on with the same page. */
export const resume = () => {
  sessionEnded.set(0);
  returned.update((times) => times + 1);
};

const signedInAgain = () =>
  new Promise<void>((resolve) => {
    const stop = sessionEnded.subscribe((ended) => {
      if (ended) return;
      resolve();
      // The first call comes before subscribe has given back how to stop.
      queueMicrotask(() => stop());
    });
  });

/**
 * Signing in answers 401 itself, for a wrong password. The page where somebody
 * lets an agent in goes to the sign-in page by itself.
 */
const SIGNING_IN = /\/users\/(login|logout|tap|account\/)|\/agents\/sign-ins/;

/**
 * Sends a request from a page. When the session turns out to have ended, the
 * request waits until the person signed in again and then goes out once more,
 * so nothing they did is lost.
 */
export const sendWatched = async (
  url: RequestInfo | URL,
  send: () => Promise<Response>,
) => {
  if (typeof window === "undefined" || SIGNING_IN.test(String(url))) {
    return send();
  }
  let response: Response;
  try {
    response = await send();
  } catch (error) {
    checkConnection();
    throw error;
  }
  if (response.status !== 401 || !get(siteUser)) return response;
  // It can also mean that this person may not do it.
  if (!get(sessionEnded) && (await checkConnection()) !== "signed out") {
    return response;
  }
  sessionEnded.update((times) => times + 1);
  await signedInAgain();
  return send();
};
