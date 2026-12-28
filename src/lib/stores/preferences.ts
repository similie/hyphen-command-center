import { UserApi } from "$lib/api";
import type { Preferences } from "$lib/preferences";
import { showTheme } from "$lib/theme";
import type { UserConfig } from "$lib/types";
import { get, writable } from "svelte/store";

/** How the person who is signed in wants to see things. */
export const preferences = writable<Preferences>({
  theme: null,
  times: null,
  units: null,
});

/** Takes what is kept for them, so it is the same on every browser they use. */
export const adoptPreferences = (kept?: UserConfig) => {
  const { theme = null, times = null, units = null } = kept ?? {};
  preferences.set({ theme, times, units });
  if (theme) showTheme(theme);
};

/** Shows it at once and keeps it. Fails when it could not be kept. */
export const prefer = async (chosen: Partial<Preferences>) => {
  const before = get(preferences);
  preferences.update((now) => ({ ...now, ...chosen }));
  if (chosen.theme) showTheme(chosen.theme);
  try {
    await new UserApi().prefer(chosen);
  } catch (error) {
    preferences.set(before);
    throw error;
  }
};
