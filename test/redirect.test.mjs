import assert from "node:assert/strict";
import { test } from "node:test";
import { afterSignIn, localTarget } from "../src/lib/utils/redirect.ts";

const here = "https://hyphen.example.test";

test("a reload goes to pages on this site", () => {
  assert.equal(localTarget("/devices", here), `${here}/devices`);
  assert.equal(localTarget("/devices/1?tab=2#top", here), `${here}/devices/1?tab=2#top`);
  assert.equal(localTarget(`${here}/about`, here), `${here}/about`);
});

test("a reload never runs a script or leaves the site", () => {
  for (const value of [
    "javascript:alert(1)",
    " javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html,<script>1</script>",
    "blob:https://hyphen.example.test/1",
    "https://evil.example",
    "//evil.example",
    "\\\\evil.example",
    "/\\evil.example",
    "https://hyphen.example.test@evil.example",
    "https://hyphen.example.test.evil.example",
    "http://hyphen.example.test",
    "https://[",
    "",
    null,
  ])
    assert.equal(localTarget(value, here), null, String(value));
});

test("after signing in somebody comes back to the page they wanted", () => {
  const from = (next) => afterSignIn(new URL(`${here}/signin?${new URLSearchParams({ next })}`));
  assert.equal(from("/oauth/approve?client_id=1&state=a%26b"), `${here}/oauth/approve?client_id=1&state=a%26b`);
  for (const next of ["https://evil.example", "//evil.example", "javascript:alert(1)", ""]) assert.equal(from(next), "/", next);
  assert.equal(afterSignIn(new URL(`${here}/signin`)), "/");
});
