import { loadI18n } from "$lib/i18n";
import { waitLocale } from "svelte-i18n";
import { mount } from "svelte";
import App from "./App.svelte";
import "./app.css";

const start = async () => {
  await loadI18n();
  await waitLocale();
  mount(App, { target: document.getElementById("app")! });
};
void start();
