import assert from "node:assert/strict";
import { request as httpRequest } from "node:http";
import { test } from "node:test";
import { createUser, mailTo, setConfig, sql, stack } from "./support/app.mjs";

/** fetch won't send another site's Host header, so this uses a plain request. */
const postAs = (host, path, body, headers = {}) =>
  new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = httpRequest(
      stack.app + path,
      { method: "POST", headers: { host, "content-type": "application/json", "content-length": Buffer.byteLength(data), ...headers } },
      (res) => {
        let text = "";
        res.on("data", (d) => (text += d)).on("end", () => resolve({ status: res.statusCode, text }));
      },
    );
    req.on("error", reject);
    req.end(data);
  });
const hrefs = (mail) => [...mail.body.matchAll(/https?:\/\/[^\s"'<>)\]]+/g)].map((m) => m[0]);

for (const url of ["https://hyphen.example.test", "https://hyphen.example.test/"]) {
  test(`a reset link points to ${url}, whatever the request says`, async () => {
    await setConfig({ application_url: url });
    const user = await createUser();
    const res = await postAs("evil.example", "/api/v1/users/account/password/reset", { identifier: user.username }, { "x-forwarded-host": "evil.example" });
    assert.equal(res.status, 200);
    const [mail] = await mailTo(user.email);
    assert.doesNotMatch(mail.body, /evil\.example/);
    const [{ token }] = await sql`select token from verification_token where user_id = ${user.uid}`;
    assert.ok(hrefs(mail).includes(`https://hyphen.example.test/account/forgot-password/${token}`), hrefs(mail).join("\n"));
  });
}

test("an invitation sent again points to this site too", async () => {
  await setConfig({ application_url: "https://hyphen.example.test" });
  const email = `r-${Date.now()}@example.test`;
  const [{ uid }] = await sql`insert into registration ${sql({ name: "New", email })} returning uid`;
  const res = await postAs("evil.example", "/api/v1/users/account/invite/resend", { token: uid });
  assert.equal(res.status, 200, res.text);
  const [mail] = await mailTo(email);
  assert.doesNotMatch(mail.body, /evil\.example/);
  assert.ok(hrefs(mail).includes(`https://hyphen.example.test/api/v1/users/account/verify/${uid}`), hrefs(mail).join("\n"));
});
