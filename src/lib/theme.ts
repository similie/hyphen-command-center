import { writable } from "svelte/store";

// The key flowbite's switch used, so the choice people made before still holds.
const KEY = "THEME_PREFERENCE_KEY";

export const isNight = writable(true);

/** Reads what app.html chose before the first paint. */
export const readTheme = () =>
  isNight.set(document.documentElement.classList.contains("dark"));

export const toggleTheme = () => {
  const night = document.documentElement.classList.toggle("dark");
  isNight.set(night);
  try {
    localStorage.setItem(KEY, night ? "dark" : "light");
  } catch {
    // Private windows may refuse; the choice then lasts until the page closes.
  }
};
