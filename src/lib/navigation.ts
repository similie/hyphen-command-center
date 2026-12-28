import { UserRoles } from "$lib/types";

export type NavLink = {
  href: string;
  label: string;
  role: UserRoles;
  /** Pages that belong to this one. They are tabs on the page and need the same role. */
  tabs?: { href: string; label: string }[];
};

/** The main navigation. The server refuses the same pages, see src/routes/+layout.server.ts. */
export const NAVIGATION: NavLink[] = [
  { href: "/", label: "Fleet", role: UserRoles.GUEST },
  { href: "/devices", label: "Devices", role: UserRoles.USER },
  { href: "/admin/events", label: "Events", role: UserRoles.USER_MANAGER },
  {
    href: "/admin/devices/sensors",
    label: "Sensors",
    role: UserRoles.USER_MANAGER,
  },
  {
    href: "/admin/devices",
    label: "Profiles",
    role: UserRoles.USER_MANAGER,
    tabs: [
      { href: "/admin/devices", label: "Profiles" },
      { href: "/admin/devices/firmware", label: "Firmware repositories" },
    ],
  },
  {
    href: "/admin/forwarders",
    label: "Forwarders",
    role: UserRoles.USER_MANAGER,
    tabs: [
      { href: "/admin/forwarders", label: "Forwarders" },
      { href: "/admin/forwarders/templates", label: "Templates" },
      { href: "/admin/forwarders/forwardmaps", label: "Forward maps" },
      { href: "/admin/forwarders/decoders", label: "Decoders" },
    ],
  },
  { href: "/users", label: "Users", role: UserRoles.USER_MANAGER },
  { href: "/admin/settings", label: "Settings", role: UserRoles.ADMIN },
];

const owns = (link: NavLink, path: string) =>
  link.href === path || !!link.tabs?.some((tab) => tab.href === path);

/** The link to show as current. A device's page belongs to Devices. */
export const currentLink = (path: string) =>
  NAVIGATION.find((link) => owns(link, path)) ??
  NAVIGATION.find(
    (link) => link.href !== "/" && path.startsWith(`${link.href}/`),
  );

export const linksFor = (role?: UserRoles) =>
  NAVIGATION.filter((link) => (role ?? UserRoles.BLOCKED) >= link.role);

/** The role a page needs, if it is in the navigation. */
export const roleFor = (path: string) =>
  NAVIGATION.find((link) => owns(link, path))?.role;
