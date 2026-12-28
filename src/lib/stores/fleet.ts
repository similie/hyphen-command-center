import { writable } from "svelte/store";

/** When the last message came, while every device is quiet. See utils/quiet.ts. */
export const fleetQuiet = writable<number | null>(null);

/** How many devices are online now. The Fleet page keeps it live while it is open. */
export const fleetCount = writable<{ online: number; total: number } | undefined>();
