import {
  APPLICATION_ROUTING,
  type SiteRoutingModel,
  type UserConfig,
  type SiteConfig,
  type Session,
  UserRoles,
} from "$lib";
import { countWaiting, isNewInstall, UserQuery } from "$lib/server/db/query";
import { redirect } from "@sveltejs/kit";
import type { RequestEvent, ServerLoadEvent } from "@sveltejs/kit";
import { roleFor } from "$lib/navigation";
import type { IDeviceProfile } from "$lib";
import { LicenseAgreementQuery, readApi } from "$lib/server";

const unrestrictedPaths: RegExp[] = [
  /^\/error/,
  /^\/signin/,
  /^\/setup$/,
  /^\/api\/v1\/users\/account/,
  /^\/api\/v1\/users\/login/,
  /^\/api\/v1\/users\/logout/,
  /^\/api\/v1\/users\/signup/,
  /^\/api\/v1\/users\/valid/,
  /^\/api\/v1\/users\/forgot-password/,
  /^\/api\/v1\/payments\/success/,
  /^\/api\/v1\/payments\/cancel/,
  /^\/api\/v1\/payments\/webhook/,
  /^\/api\/v1\/forms\/applications/,
  /^\/account/,
  /^\/documentation/,
  /^\/public/,
];

/** Where somebody lets the program of an agent in. */
const LET_IN = "/oauth/approve";

const findUnrestrictedPath = (
  path: string,
  publicPaths: SiteRoutingModel[] = [],
  method?: string,
) => {
  // Then, when converting publicPaths, force the output type to RegExp[]:
  const publicRegexes: RegExp[] = publicPaths
    .filter((p) => {
      return typeof p.method === "undefined" || p.method === method;
    })
    .map((p) =>
      p.path === "/"
        ? /^\/$/ // For the root/index page
        : new RegExp("^" + p.path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );

  const allRegexes: RegExp[] = [...unrestrictedPaths, ...publicRegexes];
  return allRegexes.some((regex) => regex.test(path));
};

const fulfillPublicPaths = async (
  session: Session | null,
  config: SiteConfig | null,
  event: RequestEvent,
) => {
  let userConfig: UserConfig | undefined = undefined;
  if (session?.uid) {
    userConfig = await event.locals.userConfig(session.uid);
  }
  return { session, config, userConfig };
};

export const load = async (event: ServerLoadEvent) => {
  // The Users page asks again when somebody was let in.
  event.depends("app:waiting");
  const method = event.request.method;
  const path = event.url.pathname;
  if (path.startsWith("/public/")) {
    // Everybody gets the same page. So nothing of this install or of who is signed in is in it.
    return { config: null, session: null };
  }
  const settings = await event.locals.config();
  const routing = APPLICATION_ROUTING();

  if (!settings) {
    // Nothing on any page works without them, so say so instead.
    throw new Error("The site settings could not be read");
  }
  if (path !== routing.USERS.setup && (await isNewInstall())) {
    throw redirect(303, routing.USERS.setup);
  }
  const forStrangers = { ...settings, mapSource: undefined };
  if (path === routing.USERS.tap) {
    return { config: forStrangers, session: null };
  }
  const session = await event.locals.auth();
  // The address of the map can hold a key.
  const config = session ? settings : forStrangers;
  const publicPaths = await event.locals.publicPaths(config);
  const unrestricted = findUnrestrictedPath(path, publicPaths, method);
  if (unrestricted) {
    return await fulfillPublicPaths(session, config, event);
  }

  if (!session?.user) {
    // A program is waiting for this person, so they come back here.
    const next =
      path === LET_IN ? `?next=${encodeURIComponent(path + event.url.search)}` : "";
    throw redirect(303, routing.USERS.signin + next);
  }
  if (session.user.resetPassword && path !== routing.USERS.password) {
    throw redirect(303, routing.USERS.password);
  }
  if (!session.user.resetPassword && path === routing.USERS.password) {
    throw redirect(303, routing.USERS.profile);
  }

  const lq = new LicenseAgreementQuery();
  const licenseAgreement = await lq.mostRecent(config);
  // Check if the user is allowed to access the requested path
  if ((roleFor(path) ?? UserRoles.UNRESTRICTED) > session.user.role) {
    throw redirect(303, `${routing.ERRORS[403]}?for=${path}`);
  }

  let profiles: IDeviceProfile[] = [];
  try {
    const sort = encodeURIComponent('{"name":"ASC"}');
    profiles = (await readApi(event, `deviceprofiles/?sort=${sort}`)) ?? [];
  } catch (error) {
    console.error("Error loading device profiles:", error);
  }

  try {
    const userConfig = await event.locals.userConfig(session.uid);
    return {
      waiting:
        session.user.role >= UserRoles.USER_MANAGER ? await countWaiting() : 0,
      session,
      config,
      userConfig,
      profiles,
      licenseAgreement,
    };
  } catch (error) {
    console.error("Error loading userConfig and llmConfig", error);
    return { session, config };
  }
};
