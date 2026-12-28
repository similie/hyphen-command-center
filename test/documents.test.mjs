// Files people upload: avatars and form attachments.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createUser, del, findUser, get, ROLE, sql, stack, tokenFor } from "./support/app.mjs";

const upload = async (as, { text = "hello", headers = {} } = {}) => {
  const form = new FormData();
  form.append("files", new File([text], "a.txt", { type: "text/plain" }));
  const res = await fetch(`${stack.app}/api/v1/documents/app`, { method: "POST", body: form, headers: { ...(as ? { cookie: `e_ses_val=${tokenFor(as)}` } : {}), ...headers } });
  return { status: res.status, doc: (await res.json().catch(() => []))[0] };
};
const exists = async ({ uid }) => (await sql`select count(*)::int as n from app_documents where uid = ${uid}`)[0].n === 1;
const remove = (as, ...docs) => del("/api/v1/documents/app", { documents: docs.map((d) => d.uid ?? d) }, { as });

test("the address of a document is only an address", async () => {
  const victim = await createUser();
  const { doc } = await upload(victim);
  for (const uid of [doc.uid, randomUUID()]) {
    const command = `'; update "user" set name = 'Changed' where uid = '${victim.uid}'; --`;
    for (const as of [undefined, victim]) {
      const res = await get(`/api/v1/documents/app/${encodeURIComponent(uid + command)}`, { as });
      assert.equal((await findUser(victim.uid)).name, victim.name);
      assert.ok(res.status >= 400, String(res.status));
    }
    const always = await get(`/api/v1/documents/app/${encodeURIComponent(`${uid}' or role <= 5 --`)}`);
    assert.ok(always.status >= 400);
  }
  assert.equal((await get(`/api/v1/documents/app?documents=${doc.uid}${encodeURIComponent("' --")}`, { as: victim })).text, "[]");
});

test("only the person who uploaded a document, or an Admin, can delete it", async () => {
  const owner = await createUser();
  const [mine, second, third] = [(await upload(owner)).doc, (await upload(owner)).doc, (await upload(owner)).doc];
  for (const role of [ROLE.VISITOR, ROLE.MANAGER, ROLE.USER_MANAGER]) {
    const someone = await createUser({ role });
    const own = (await upload(someone)).doc;
    // The document's role is the one they have, which used to be enough.
    const theirs = (await upload(owner, { headers: { "Property-Role": String(role) } })).doc;
    const res = await remove(someone, mine, theirs, own);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.map((d) => d.uid), [own.uid], "their own one still goes");
    assert.deepEqual([await exists(mine), await exists(theirs), await exists(own)], [true, true, false]);
  }
  assert.notEqual((await remove(undefined, mine)).status, 200);
  assert.deepEqual((await remove(owner, mine)).json.map((d) => d.uid), [mine.uid]);
  assert.deepEqual((await remove(await createUser({ role: ROLE.ADMIN }), second)).json.map((d) => d.uid), [second.uid]);
  assert.equal(await exists(third), true, "nothing else goes");
  assert.equal((await remove(owner, ["not-an-id"], { uid: null })).status, 200);
  assert.equal(await exists(third), true);
});

test("a document belongs to the person who uploaded it", async () => {
  const [me, other] = [await createUser(), await createUser()];
  const { status, doc } = await upload(me, { headers: { token: other.uid } });
  assert.equal(status, 200);
  assert.equal(doc.ownerUid, me.uid);
  assert.notEqual((await upload(undefined, { headers: { token: other.uid } })).status, 200, "a stranger can't upload");
});

test("people still see their documents", async () => {
  const me = await createUser();
  const { doc } = await upload(me, { text: "my file" });
  assert.deepEqual((await get(`/api/v1/documents/app?documents=${doc.uid}`, { as: me })).json.map((d) => d.uid), [doc.uid]);
  assert.equal((await get(`/api/v1/documents/app/${doc.uid}`, { as: me })).text, "my file");
  assert.ok((await get(`/api/v1/documents/app/${doc.uid}`)).status >= 400, "a stranger can't open it");
  const open = (await upload(me, { text: "for everyone", headers: { "Property-Role": "1" } })).doc;
  assert.equal((await get(`/api/v1/documents/app/${open.uid}?size=md`)).text, "for everyone");
});

test("a document opens for its owner, and for the roles it is meant for", async () => {
  const owner = await createUser({ role: ROLE.MANAGER });
  const people = Object.fromEntries(await Promise.all(["VISITOR", "MANAGER", "ADMIN"].map(async (r) => [r, await createUser({ role: ROLE[r] })])));
  const [registration] = await sql`insert into registration ${sql({ name: "Someone new", email: `d-${randomUUID()}@example.test`, active: true, verified: true })} returning uid`;
  const read = async (doc, options) => (await get(`/api/v1/documents/app/${doc.uid}`, options)).status;
  const report = (await upload(owner, { headers: { "Property-Role": String(ROLE.MANAGER) } })).doc;
  assert.deepEqual([await read(report, { as: owner }), await read(report, { as: people.MANAGER }), await read(report, { as: people.ADMIN })], [200, 200, 200]);
  assert.equal(await read(report, { as: people.VISITOR }), 401, "a visitor who knows the id");
  assert.equal(await read(report), 401, "a stranger");
  for (const options of [{ headers: { token: registration.uid } }, { headers: { token: owner.uid }, as: people.VISITOR }]) assert.equal(await read(report, options), 401, "a sign-up in progress");
  assert.equal(await read({ uid: `${report.uid}?token=${registration.uid}` }), 401);
  assert.equal((await get(`/api/v1/documents/app/${randomUUID()}`, { as: owner })).status, 401, "it doesn't tell which ids exist");

  // What the avatar form sends.
  const avatar = (await upload(people.ADMIN, { headers: { "Property-Role": String(ROLE.GUEST) } })).doc;
  for (const as of [undefined, ...Object.values(people)]) assert.equal(await read(avatar, { as }), 200, "avatars stay visible");
  const res = await fetch(`${stack.app}/api/v1/documents/app/${report.uid}`, { headers: { cookie: `e_ses_val=${tokenFor(owner)}` } });
  assert.match(res.headers.get("cache-control"), /private/, "a proxy may not keep a copy");
});
