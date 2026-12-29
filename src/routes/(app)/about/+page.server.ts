import { EmailQuery } from "$lib/server/db/query";
import { version } from "../../../../package.json";

export const load = async () => ({
  version,
  lastEmail: await new EmailQuery().newest(),
});
