import { browser } from "$app/environment";
import { asSeen } from "$lib/roles";
import type { UserModel, UserRoles, UUID } from "$lib/types";
import { writable } from "svelte/store";

/**
 * Looking at Hyphen as another role. It is only a view: the session keeps the
 * real role, and the servers go by that. It stays in this tab.
 */
type View = { uid: UUID; role: UserRoles };
const KEY = "view-as";
/** What was chosen before the page was loaded again. */
const kept = (): View | null => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
};
export const viewAs = writable<View | null>(browser ? kept() : null);

const keep = (view: View | null) => {
  viewAs.set(view);
  try {
    if (view) sessionStorage.setItem(KEY, JSON.stringify(view));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Private windows may refuse. It then ends when the page is loaded again.
  }
};
export const startViewing = ({ uid }: UserModel, role: UserRoles) =>
  keep({ uid, role });
export const stopViewing = () => keep(null);

/** A person as the pages should treat them. Someone else's view is not theirs. */
export const seenAs = (user: UserModel | undefined, view: View | null) =>
  asSeen(user, view && view.uid === user?.uid ? view.role : undefined);
