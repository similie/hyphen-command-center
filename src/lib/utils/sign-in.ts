import type { LoginResponse } from "$lib/types";

/** What to tell someone who could not sign in. */
export const signInProblem = (answer: LoginResponse | null) => {
  if (answer?.pending) {
    return "Your account is waiting for approval. Someone who manages users has to let you in first.";
  }
  if (answer?.limited) {
    return "Too many tries. Wait an hour, then try again.";
  }
  return "That username or password is not right. Try again, or reset your password.";
};

/** The reason a request failed, from its status. 0 is when there was no answer. */
export const requestProblem = (status = 0) => {
  if (status === 429) {
    return "Too many tries. Wait an hour, then try again.";
  }
  return status
    ? "Something broke on our side. Try again in a moment."
    : "Command Center did not answer. Check your connection and try again.";
};

/** Enough of an address to recognise it: p•••@example.org */
export const maskEmail = (value: string) =>
  value.replace(/^(.)[^@]*@/, "$1•••@");

/** A username from an email address, made long enough with digits. */
export const suggestUsername = (email = "") => {
  const name = email
    .split("@")[0]
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "");
  const missing = name ? Math.max(0, 8 - name.length) : 0;
  const digits = Array.from({ length: missing }, () =>
    Math.floor(Math.random() * 10),
  );
  return name + digits.join("");
};
