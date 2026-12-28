import { readable } from "svelte/store";

/** The time, every 30 seconds. For words like "Online" and "3 minutes ago". */
export const clock = readable(Date.now(), (set) => {
  const tick = () => set(Date.now());
  tick();
  const timer = setInterval(tick, 30_000);
  return () => clearInterval(timer);
});
