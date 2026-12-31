import { eq } from "drizzle-orm";
import type { AgentTable, AppTable } from "../schema";
import { db } from "./db.server";

const EVERY = 5 * 60_000;
/** Notes that something is in use. Not at every call, and never in its way. */
export const noteUsedIn = (known: typeof AgentTable | typeof AppTable) => {
  // Both have the same columns for this.
  const table = known as typeof AppTable;
  const lately = new Map<string, number>();
  return (uid: string, now = Date.now()) => {
    if (now - (lately.get(uid) ?? 0) < EVERY) return;
    lately.set(uid, now);
    db.update(table)
      // Without this it would count as a change to it.
      .set({ lastUsedAt: new Date(now), updated_at: table.updated_at as any })
      .where(eq(table.uid, uid))
      .catch((e: any) => console.error("Last use not saved:", e.message));
  };
};
