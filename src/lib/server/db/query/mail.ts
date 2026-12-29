import type { Email } from "$lib/types";
import { desc } from "drizzle-orm";
import { EmailTable } from "../schema";
import { ModelQuery } from "./model-query";

export class EmailQuery extends ModelQuery<Email> {
  public constructor() {
    super(EmailTable);
  }

  /** When the last email was tried, and how it went. Never to whom. */
  public async newest() {
    const [row] = await this.db
      .select({
        at: EmailTable.created_at,
        sent: EmailTable.sent,
        error: EmailTable.error,
      })
      .from(EmailTable)
      .orderBy(desc(EmailTable.created_at))
      .limit(1);
    if (!row) return null;
    const { at, sent, error } = row;
    const state = sent ? "sent" : error ? "failed" : "waiting";
    return { at, state } as const;
  }
}
