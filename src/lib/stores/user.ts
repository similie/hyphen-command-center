import type { UserModel } from "$lib/types";
import { writable } from "svelte/store";
export const siteUser = writable<UserModel | undefined>(undefined);
