import { writable } from "svelte/store";

/** When the last message came, while every device is quiet. See utils/quiet.ts. */
export const fleetQuiet = writable<number | null>(null);
