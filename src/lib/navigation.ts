import { UserRoles } from "$lib/types";

export type NavLink = {
  href: string;
  label: string;
  role: UserRoles;
  /** Pages that belong to this one. They are tabs on the page, and some need more. */
  tabs?: { href: string; label: string; role?: UserRoles }[];
};

/** The main navigation. The server refuses the same pages, see src/routes/+layout.server.ts. */
export const NAVIGATION: NavLink[] = [
  { href: "/", label: "Fleet", role: UserRoles.GUEST },
  { href: "/devices", label: "Devices", role: UserRoles.USER },
  {
    href: "/events",
    label: "Events",
    role: UserRoles.USER,
    tabs: [
      { href: "/events", label: "Device problems" },
      { href: "/admin/events", label: "Messages", role: UserRoles.USER_MANAGER },
    ],
  },
  { href: "/sites", label: "Sites", role: UserRoles.USER },
  {
    href: "/sensors",
    label: "Sensors",
    role: UserRoles.USER,
    tabs: [
      { href: "/sensors", label: "Sensors" },
      { href: "/highlights", label: "Highlights" },
    ],
  },
  {
    href: "/admin/devices",
    label: "Profiles",
    role: UserRoles.USER_MANAGER,
    tabs: [
      { href: "/admin/devices", label: "Profiles" },
      { href: "/admin/devices/commands", label: "Functions" },
      { href: "/admin/devices/finished", label: "Finished firmware" },
      { href: "/admin/devices/firmware", label: "Firmware repositories" },
    ],
  },
  {
    href: "/admin/forwarders",
    label: "Forwarders",
    role: UserRoles.USER_MANAGER,
    tabs: [
      { href: "/admin/forwarders", label: "Forwarders" },
      { href: "/admin/forwarders/flows", label: "Flows" },
      { href: "/admin/forwarders/lost", label: "Not delivered" },
      { href: "/admin/forwarders/connections", label: "Connections" },
      { href: "/admin/forwarders/templates", label: "Templates" },
      { href: "/admin/forwarders/forwardmaps", label: "Forward maps" },
      { href: "/admin/forwarders/decoders", label: "Decoders" },
    ],
  },
  {
    href: "/agents",
    label: "Agents",
    role: UserRoles.MANAGER,
    tabs: [
      { href: "/agents", label: "Agents" },
      { href: "/apps", label: "Apps", role: UserRoles.ADMIN },
    ],
  },
  { href: "/users", label: "Users", role: UserRoles.USER_MANAGER },
  { href: "/admin/settings", label: "Settings", role: UserRoles.ADMIN },
];

/** The pages of one device, after its address. */
export const DEVICE_TABS = [
  { path: "", label: "Overview", role: UserRoles.USER },
  { path: "sensors", label: "Sensors", role: UserRoles.USER },
  { path: "forwarders", label: "Forwarders", role: UserRoles.MANAGER },
  { path: "controls", label: "Controls", role: UserRoles.MANAGER },
];

const owns = (link: NavLink, path: string) =>
  link.href === path || !!link.tabs?.some((tab) => tab.href === path);
const isInside = ({ href, tabs = [] }: NavLink, path: string) =>
  [href, ...tabs.map((tab) => tab.href)].some(
    (start) => start !== "/" && path.startsWith(`${start}/`),
  );

/** The link to show as current. A device's page belongs to Devices. */
export const currentLink = (path: string) =>
  NAVIGATION.find((link) => owns(link, path)) ??
  NAVIGATION.find((link) => isInside(link, path));

/** The tabs of a page that this person may open. */
export const tabsFor = (path: string, role?: UserRoles) => {
  const link = currentLink(path);
  return (link?.tabs ?? []).filter(
    (tab) => (role ?? UserRoles.BLOCKED) >= (tab.role ?? link!.role),
  );
};

export const linksFor = (role?: UserRoles) =>
  NAVIGATION.filter((link) => (role ?? UserRoles.BLOCKED) >= link.role);

/** The role a page needs, if it is in the navigation or belongs to a page that is. */
export const roleFor = (path: string) => {
  const own = NAVIGATION.flatMap(({ tabs = [] }) => tabs).find(
    ({ href, role }) => role && (path === href || path.startsWith(`${href}/`)),
  );
  if (own) return own.role;
  const tab = /^\/devices\/[^/]+\/([^/]+)/.exec(path)?.[1];
  return (
    DEVICE_TABS.find((one) => tab && one.path === tab)?.role ??
    currentLink(path)?.role
  );
};
