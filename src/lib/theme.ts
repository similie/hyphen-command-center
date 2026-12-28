import type { Theme } from "$lib/preferences";
import { writable } from "svelte/store";

// The key flowbite's switch used, so the choice people made before still holds.
const KEY = "THEME_PREFERENCE_KEY";

export const isNight = writable(true);

/** Reads what app.html chose before the first paint. */
export const readTheme = () =>
  isNight.set(document.documentElement.classList.contains("dark"));

/** This browser remembers it too, for the first paint and the sign-in page. */
export const showTheme = (theme: Theme) => {
  document.documentElement.classList.toggle("dark", theme === "dark");
  readTheme();
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Private windows may refuse; the choice then lasts until the page closes.
  }
};
