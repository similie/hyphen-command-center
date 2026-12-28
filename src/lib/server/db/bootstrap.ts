import { execSync } from "node:child_process";
import { PUBLISHED_PASSWORD, seed } from "./seeds";
import { ConfigTable, UserTable } from "./schema";
import { and, eq } from "drizzle-orm";
import { db } from "./query/db.server";
import { isNewInstall, makeSetupCode } from "./query/setup";

/** What Postgres answers when a table isn't there. */
const UNKNOWN_TABLE = "42P01";

const hasSettings = async () => (await db.$count(ConfigTable)) > 0;

/**
 * Gets a new install ready: its tables, its settings, and the code its first
 * person needs. Fails when the database can't be reached yet, and can then be
 * tried again. It does nothing to an install that has people.
 */
export async function bootstrap() {
  let ready: boolean;
  try {
    ready = await hasSettings();
  } catch (e: any) {
    if ((e.cause ?? e).code !== UNKNOWN_TABLE) throw e;
    console.log("A new database. Making the tables.");
    execSync("npm run migrate", { stdio: "inherit" });
    ready = await hasSettings();
  }
  if (!ready) await seed(db);
  if (!(await isNewInstall())) return warnAboutPublishedPassword();
  const code = makeSetupCode();
  if (!code) return;
  console.log(`
🔑 Nobody is here yet. Open this install in a browser to become its admin.
   Setup code: ${code}
`);
}

const warnAboutPublishedPassword = async () => {
  const [user] = await db
    .select({ username: UserTable.username })
    .from(UserTable)
    .where(
      and(
        eq(UserTable.password, PUBLISHED_PASSWORD),
        eq(UserTable.active, true),
      ),
    );
  if (user) {
    console.warn(
      `⚠️  ${user.username} still has the password that used to be in the README. Sign in and change it now.`,
    );
  }
};
