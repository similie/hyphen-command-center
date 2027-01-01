import { browser } from "$app/environment";
import { loadI18n, loadServerI18n } from "$lib/i18n/t";

/** The words are there before the first paint, also when the scripts come late. */
export const load = async () => {
  await (browser ? loadI18n() : loadServerI18n());
};
