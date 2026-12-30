/**
 * What each role is called and may do, in words. The numbers are those of
 * UserRoles. The servers decide; this only says it, so keep it the same as
 * src/middleware/access.ts in the API and the rules in db/query/user.ts here.
 */
export const ROLE_NAMES: Record<number, string> = {
  5: "Admin",
  4: "User manager",
  3: "Manager",
  2: "Visitor",
  1: "Guest",
  0: "Blocked",
};

export const ROLE_ABOUT: Record<number, string> = {
  5: "Everything",
  4: "People and fleet settings",
  3: "Devices and firmware",
  2: "Can look, not change",
  1: "Nothing until someone lets them in",
  0: "Can't sign in",
};

/** The roles somebody can be given, lowest first. */
export const GIVEN_ROLES = [2, 3, 4, 5];

/** Why a page didn't open. */
export const FOR_ROLE: Record<number, string> = {
  3: "It is for managers, user managers and admins.",
  4: "It is for user managers and admins.",
  5: "It is for admins.",
};

/** From which role on something is possible. */
export const MAY = [
  { what: "Look at the fleet, devices, events and sites", from: 2 },
  { what: "Change devices and sites, flash firmware and take problems", from: 3 },
  { what: "Connect agents, and stop all of them", from: 3 },
  { what: "Change sensors, highlights, profiles and forwarders for everyone", from: 4 },
  { what: "Invite, change and block people", from: 4 },
  { what: "Make someone an admin, or change an admin", from: 5 },
  { what: "Change the settings, decoders and firmware repositories, and let agents reach devices", from: 5 },
];

/**
 * Someone as a page should treat them while they look at Hyphen as another
 * role. It can only take away, and only on the page: the session stays theirs.
 */
export const asSeen = <P extends { role: number }>(
  person: P | undefined,
  as: number | undefined,
): P | undefined =>
  person && as !== undefined && as < person.role ? { ...person, role: as } : person;
