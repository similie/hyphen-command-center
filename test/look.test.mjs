import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createUser, get, ROLE } from "./support/app.mjs";

const theme = readFileSync("src/theme.css", "utf8");
const tokens = (block) =>
  Object.fromEntries([...block.matchAll(/--color-([\w-]+): (#[0-9a-f]{6});/g)].map(([, name, value]) => [name, value]));
const day = tokens(theme.slice(theme.indexOf("@theme"), theme.indexOf(".dark {")));
const night = tokens(theme.slice(theme.indexOf(".dark {"), theme.indexOf("@layer base")));

const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

test("text can be read on every background, by day and by night", () => {
  const weak = [];
  for (const [name, colours] of Object.entries({ day, night }))
    for (const text of ["ink", "muted", "brand-text", "offline", "warn"])
      for (const back of ["ground", "surface", "raised", "tint"]) {
        const ratio = contrast(colours[text], colours[back]);
        if (ratio < 4.5) weak.push(`${name}: ${text} on ${back} is ${ratio.toFixed(2)}`);
      }
  for (const colours of [day, night]) assert.ok(contrast(colours["on-brand"], colours.brand) >= 4.5);
  assert.deepEqual(weak, []);
});

test("both themes define the same colours", () => {
  assert.deepEqual(Object.keys(night).sort(), Object.keys(day).sort());
});

test("a page is only for the roles that see it in the navigation", async () => {
  const pages = {
    "/": ROLE.GUEST,
    "/devices": ROLE.VISITOR,
    "/events": ROLE.VISITOR,
    "/admin/events": ROLE.USER_MANAGER,
    "/admin/devices": ROLE.USER_MANAGER,
    "/admin/devices/firmware": ROLE.USER_MANAGER,
    "/admin/devices/finished": ROLE.USER_MANAGER,
    "/sites": ROLE.VISITOR,
    "/sites/new-york": ROLE.VISITOR,
    "/sensors": ROLE.VISITOR,
    "/sensors/new": ROLE.VISITOR,
    "/highlights": ROLE.VISITOR,
    "/highlights/new": ROLE.VISITOR,
    "/admin/forwarders": ROLE.USER_MANAGER,
    "/admin/forwarders/flows": ROLE.USER_MANAGER,
    "/admin/forwarders/flows/0d9d2f0e-1111-4222-8333-444455556666": ROLE.USER_MANAGER,
    "/admin/forwarders/lost": ROLE.USER_MANAGER,
    "/admin/forwarders/connections": ROLE.USER_MANAGER,
    "/admin/forwarders/templates": ROLE.USER_MANAGER,
    "/admin/forwarders/forwardmaps": ROLE.USER_MANAGER,
    "/admin/forwarders/decoders": ROLE.USER_MANAGER,
    "/agents": ROLE.MANAGER,
    "/apps": ROLE.ADMIN,
    "/users": ROLE.USER_MANAGER,
    "/admin/settings": ROLE.ADMIN,
  };
  const people = await Promise.all([ROLE.VISITOR, ROLE.MANAGER, ROLE.USER_MANAGER, ROLE.ADMIN].map((role) => createUser({ role })));
  for (const [page, role] of Object.entries(pages))
    for (const person of people) {
      const { status, location } = await get(page, { as: person });
      const opens = status === 200;
      assert.equal(opens, person.role >= role, `${page} for role ${person.role}: ${status}`);
      if (!opens) assert.equal(location, `/error/403?for=${page}`);
    }
});

test("nothing for the look comes from another site", async () => {
  const { text: html } = await get("/signin");
  assert.doesNotMatch(html, /fonts\.(googleapis|gstatic)/);
  assert.match(html, /THEME_PREFERENCE_KEY/, "the theme is chosen before the first paint");
  const css = readFileSync("src/fonts/geist.css", "utf8");
  for (const [, file] of css.matchAll(/url\("(.+?)"\)/g)) assert.ok(readFileSync(`src/fonts/${file}`).length > 1000, file);
  assert.doesNotMatch(css, /https?:/);
});
