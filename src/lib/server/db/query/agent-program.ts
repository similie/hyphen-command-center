import { LONGEST_NAME, MOST_ADDRESSES, MOST_PROGRAMS } from "$lib/agents";
import {
  isAddress,
  isProof,
  isSameAddress,
  OAuthError,
  resourceOf,
} from "$lib/server/oauth";
import { hashOf } from "$lib/server/utils/security";
import {
  UserRoles,
  type AgentProgram,
  type MadeAgentProgram,
  type UserModel,
  type UUID,
} from "$lib/types";
import { error, type RequestEvent } from "@sveltejs/kit";
import {
  and,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  lt,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { validate } from "uuid";
import {
  AgentCodeTable,
  AgentProgramTable,
  AgentTable,
  AgentTokenTable,
  UserTable,
} from "../schema";
import { changeAgent, listAgents, mayHaveOne, newSettings, roomFor } from "./agent";
import { db } from "./db.server";

type Program = typeof AgentProgramTable.$inferSelect;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** The program picks it up at once. */
const CODE_LASTS = 2 * MINUTE;
const ACCESS_LASTS = 60 * MINUTE;
/** Two that ask at the same time, or one that asks again. */
const AT_ONCE = MINUTE;
const REMEMBERED = 30 * DAY;

const secretFor = (kind: "a" | "r" | "s" | "c") =>
  `hyphen_${kind}_${randomBytes(32).toString("base64url")}`;

// ---------- programs
/** A name can be anything. This keeps it on one line and readable. */
const nameIn = (value: unknown) =>
  typeof value === "string"
    ? value.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, LONGEST_NAME)
    : "";
const addressesIn = (value: unknown) =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.length <= MOST_ADDRESSES &&
  value.every(isAddress)
    ? [...new Set(value)]
    : undefined;

/** Those that asked for an ID and that nobody lets in any more. */
const forgetOld = () =>
  db.delete(AgentProgramTable).where(
    and(
      isNull(AgentProgramTable.person),
      lt(
        sql`coalesce(${AgentProgramTable.usedAt}, ${AgentProgramTable.created_at})`,
        new Date(Date.now() - REMEMBERED).toISOString(),
      ),
      notExists(
        db
          .select({ uid: AgentTable.uid })
          .from(AgentTable)
          .where(eq(AgentTable.program, AgentProgramTable.uid)),
      ),
    ),
  );

/** A program asks for a client ID. That alone lets nobody in. */
export const registerProgram = async (body: unknown) => {
  const said = (body ?? {}) as Record<string, unknown>;
  const addresses = addressesIn(said.redirect_uris);
  if (!addresses) {
    throw new OAuthError(
      "invalid_redirect_uri",
      `Send 1 to ${MOST_ADDRESSES} redirect_uris. Each starts with https://, or with http:// for this computer, such as http://localhost`,
    );
  }
  const proof = said.token_endpoint_auth_method ?? "client_secret_basic";
  const asked = said.grant_types ?? ["authorization_code"];
  if (
    !["none", "client_secret_basic", "client_secret_post"].includes(proof as string) ||
    !Array.isArray(asked) ||
    !asked.includes("authorization_code")
  ) {
    throw new OAuthError(
      "invalid_client_metadata",
      "This server knows the grant types authorization_code and refresh_token, and a client secret or none",
    );
  }
  await forgetOld().catch((e: any) => console.error("Old programs stay:", e.message));
  const secret = proof === "none" ? undefined : secretFor("s");
  const [made] = await db
    .insert(AgentProgramTable)
    .values({
      name: nameIn(said.client_name) || "Unnamed program",
      addresses,
      secretHash: secret && hashOf(secret),
    })
    .returning();
  return {
    client_id: made.uid,
    client_id_issued_at: Math.floor(made.created_at.getTime() / 1000),
    client_name: made.name,
    redirect_uris: addresses,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: proof,
    ...(secret && { client_secret: secret, client_secret_expires_at: 0 }),
  };
};

const visibleTo = ({ uid, role }: UserModel) =>
  role >= UserRoles.USER_MANAGER ? undefined : eq(AgentProgramTable.person, uid);

/** Those with a client ID that people made here. */
export const listPrograms = async (viewer: UserModel, uid?: UUID) =>
  (await db
    .select({
      uid: AgentProgramTable.uid,
      name: AgentProgramTable.name,
      addresses: AgentProgramTable.addresses,
      person: { uid: UserTable.uid, name: UserTable.name },
      createdAt: AgentProgramTable.created_at,
    })
    .from(AgentProgramTable)
    .innerJoin(UserTable, eq(UserTable.uid, AgentProgramTable.person))
    .where(and(visibleTo(viewer), uid && eq(AgentProgramTable.uid, uid)))
    .orderBy(desc(AgentProgramTable.created_at))) as unknown as AgentProgram[];

/** For programs that want a client ID and a secret. This is the only time that anybody sees the secret. */
export const makeProgram = async (
  person: UserModel,
  body: unknown,
): Promise<MadeAgentProgram> => {
  const said = (body ?? {}) as Record<string, unknown>;
  const [name, addresses] = [nameIn(said.name), addressesIn(said.addresses)];
  if (!name) throw error(400, "Fill in a name");
  if (!addresses) {
    throw error(400, "The address to go back to starts with https://, or with http://localhost");
  }
  const mine = eq(AgentProgramTable.person, person.uid);
  if ((await db.$count(AgentProgramTable, mine)) >= MOST_PROGRAMS) {
    throw error(409, "You have many client IDs already. Remove one that you don't use any more");
  }
  const secret = secretFor("s");
  const [{ uid }] = await db
    .insert(AgentProgramTable)
    .values({ name, addresses, person: person.uid, secretHash: hashOf(secret) })
    .returning({ uid: AgentProgramTable.uid });
  const [program] = await listPrograms(person, uid as UUID);
  return { program, secret };
};

/** Also ends the agents that came in with it, whoever let them in. */
export const removeProgram = async (viewer: UserModel, uid: unknown) => {
  const [found] =
    typeof uid === "string" && validate(uid) ? await listPrograms(viewer, uid as UUID) : [];
  if (!found) throw error(404, "This client ID was removed already");
  const agents = await db
    .delete(AgentTable)
    .where(eq(AgentTable.program, found.uid))
    .returning({ uid: AgentTable.uid, person: AgentTable.person });
  await db.delete(AgentProgramTable).where(eq(AgentProgramTable.uid, found.uid));
  return { uid: found.uid, agents };
};

const programWith = async (uid: unknown) => {
  if (typeof uid !== "string" || !validate(uid)) return undefined;
  const [found] = await db
    .select()
    .from(AgentProgramTable)
    .where(eq(AgentProgramTable.uid, uid));
  return found;
};

/** The program behind a form, if it proves that it is that one. */
export const programBehind = async (
  { request }: RequestEvent,
  form: Record<string, string | undefined>,
): Promise<Program> => {
  let { client_id: id, client_secret: secret } = form;
  const [, basic] =
    /^Basic +(\S+) *$/i.exec(request.headers.get("authorization") ?? "") ?? [];
  if (basic) {
    const [first, ...rest] = Buffer.from(basic, "base64").toString().split(":");
    try {
      [id, secret] = [first, rest.join(":")].map(decodeURIComponent);
    } catch {
      id = undefined;
    }
  }
  const program = await programWith(id);
  const { secretHash } = program ?? {};
  if (!program || (secretHash && secretHash !== hashOf(secret ?? ""))) {
    throw new OAuthError(
      "invalid_client",
      program
        ? "The client secret is wrong"
        : "This client ID isn't known here any more. Register again",
      401,
    );
  }
  return program;
};

// ---------- a person lets one in
/** What a program wants, when everything in it is right. */
export type Ask = {
  program: Program;
  address: string;
  challenge: string;
  state: string | null;
};
/** Without `address` there is nowhere to go back to, because nobody knows whose that is. */
export type Wrong = { problem: string; code?: string; address?: string; state?: string | null };

export const readAsk = async (said: URLSearchParams, issuer: string): Promise<Ask | Wrong> => {
  const once = (name: string) => {
    const all = said.getAll(name);
    return all.length === 1 ? all[0] : null;
  };
  const program = await programWith(once("client_id"));
  if (!program) {
    return {
      problem: "This program isn't known here any more. Remove Hyphen in that program, and add it again.",
    };
  }
  const address = once("redirect_uri");
  if (!isAddress(address) || !program.addresses.some((one) => isSameAddress(one, address))) {
    return { problem: "This program wants to go back to an address that it didn't name before." };
  }
  const state = once("state");
  const wrong = (code: string, problem: string) => ({ code, problem, address, state });
  if (once("response_type") !== "code") {
    return wrong("unsupported_response_type", "This program asks in a way that Hyphen doesn't know.");
  }
  const challenge = once("code_challenge");
  if (once("code_challenge_method") !== "S256" || !/^[\w-]{43}$/.test(challenge ?? "")) {
    return wrong("invalid_request", "This program doesn't protect its way in (PKCE with S256 is missing).");
  }
  if (said.has("resource") && once("resource") !== resourceOf(issuer)) {
    return wrong("invalid_target", "This program asks for something else than this Hyphen.");
  }
  return { program, address, challenge: challenge!, state };
};

/** The agent that this person let in from this program before. */
export const agentFrom = async (person: UserModel, program: string) => {
  const [found] = await db
    .select({ uid: AgentTable.uid })
    .from(AgentTable)
    .where(and(eq(AgentTable.person, person.uid), eq(AgentTable.program, program)));
  return found && (await listAgents(person, found.uid as UUID))[0];
};

/** The person said yes. `less` when it was in before and may do less now. */
export const letIn = async (person: UserModel, ask: Ask, body: unknown) => {
  const { days, ...settings } = newSettings(body);
  const expiresAt = days ? new Date(Date.now() + days * DAY) : null;
  const program = ask.program.uid;
  const before = await agentFrom(person, program);
  let less = false;
  if (before) ({ less } = await changeAgent(person, before.uid, settings, { expiresAt }));
  else await roomFor(person);

  const code = secretFor("c");
  await db.delete(AgentCodeTable).where(lt(AgentCodeTable.expiresAt, new Date(Date.now() - DAY)));
  await db.insert(AgentCodeTable).values({
    hash: hashOf(code),
    program,
    person: person.uid,
    address: ask.address,
    challenge: ask.challenge,
    settings: { ...settings, expiresAt: expiresAt?.toISOString() ?? null },
    expiresAt: new Date(Date.now() + CODE_LASTS),
  });
  await db
    .update(AgentProgramTable)
    .set({ usedAt: new Date() })
    .where(eq(AgentProgramTable.uid, program));
  return { code, less: less ? before!.uid : undefined };
};

// ---------- what the program gets for it
const refused = (message: string) => new OAuthError("invalid_grant", message);
const SIGN_IN_AGAIN = "Sign in to Hyphen again";

const signOut = (agent: string) =>
  db.delete(AgentTokenTable).where(eq(AgentTokenTable.agent, agent));

const access = async (agent: string, ends: Date | null, from?: string) => {
  const [token, refresh] = [secretFor("a"), secretFor("r")];
  const now = Date.now();
  const until = Math.min(now + ACCESS_LASTS, ends?.getTime() ?? Infinity);
  await db.insert(AgentTokenTable).values([
    { hash: hashOf(token), agent, kind: "access", from, expiresAt: new Date(until) },
    { hash: hashOf(refresh), agent, kind: "refresh", from },
  ]);
  return {
    access_token: token,
    token_type: "Bearer",
    expires_in: Math.floor((until - now) / 1000),
    refresh_token: refresh,
  };
};

/** Somebody let it in, and it comes to get what it needs for that. */
export const exchangeCode = async (
  { uid: program }: Program,
  { code = "", code_verifier: verifier = "", redirect_uri: address }: Record<string, string | undefined>,
) => {
  const this_ = and(eq(AgentCodeTable.hash, hashOf(code)), eq(AgentCodeTable.program, program));
  const now = new Date();
  // Whatever comes of it, it works once.
  const [found] = await db
    .update(AgentCodeTable)
    .set({ usedAt: now })
    .where(and(this_, isNull(AgentCodeTable.usedAt), gt(AgentCodeTable.expiresAt, now)))
    .returning();
  if (!found) {
    const [used] = await db
      .select()
      .from(AgentCodeTable)
      .where(and(this_, isNotNull(AgentCodeTable.usedAt)));
    if (used) {
      // Somebody else has it too, and may have been the first.
      const { person } = used;
      const agents = await db
        .select({ uid: AgentTable.uid })
        .from(AgentTable)
        .where(and(eq(AgentTable.person, person), eq(AgentTable.program, program)));
      for (const { uid } of agents) await signOut(uid);
      console.warn("A program used the same code twice, so it has to ask again");
    }
    throw refused(`This code was used or ran out. ${SIGN_IN_AGAIN}`);
  }
  if (address !== undefined && address !== found.address) {
    throw refused("The redirect_uri is another one than before");
  }
  if (!isProof(verifier, found.challenge)) throw refused("The code_verifier is wrong");
  const [person] = await db.select().from(UserTable).where(eq(UserTable.uid, found.person));
  if (!person || !mayHaveOne(person)) {
    throw refused("The person who let it in is no longer a manager");
  }
  const { expiresAt, ...settings } = found.settings;
  const values = { ...settings, expiresAt: expiresAt ? new Date(expiresAt) : null };
  const [agent] = await db
    .insert(AgentTable)
    .values({ ...values, person: found.person, program })
    .onConflictDoUpdate({ target: [AgentTable.person, AgentTable.program], set: values })
    .returning({ uid: AgentTable.uid });
  return access(agent.uid, values.expiresAt);
};

/**
 * New access for a program that was let in before. The one it renews with
 * works once. If that comes back after what it got for it was used, two have
 * it, and nobody knows which one is right.
 */
export const renew = async ({ uid: program }: Program, token = "") => {
  const hash = hashOf(token);
  const [found] = await db
    .select({
      agent: AgentTable.uid,
      ends: AgentTable.expiresAt,
      usedAt: AgentTokenTable.usedAt,
      person: { active: UserTable.active, role: UserTable.role },
    })
    .from(AgentTokenTable)
    .innerJoin(AgentTable, eq(AgentTable.uid, AgentTokenTable.agent))
    .innerJoin(UserTable, eq(UserTable.uid, AgentTable.person))
    .where(
      and(
        eq(AgentTokenTable.hash, hash),
        eq(AgentTokenTable.kind, "refresh"),
        eq(AgentTable.program, program),
      ),
    );
  const now = Date.now();
  if (!found || (found.ends && found.ends.getTime() <= now)) {
    throw refused(`This agent was ended, or its time ran out. ${SIGN_IN_AGAIN}`);
  }
  if (!mayHaveOne(found.person)) {
    throw refused("The person who let it in is no longer a manager");
  }
  const { agent, ends, usedAt } = found;
  if (usedAt && now - usedAt.getTime() > AT_ONCE) {
    // An answer that got lost on the way is no reason to wake its person.
    const [used] = await db
      .select({ hash: AgentTokenTable.hash })
      .from(AgentTokenTable)
      .where(and(eq(AgentTokenTable.from, hash), isNotNull(AgentTokenTable.usedAt)))
      .limit(1);
    if (used) {
      await signOut(agent);
      console.warn(`The agent ${agent} came with an old way in, so it has to ask again`);
      throw refused(`This was used before. ${SIGN_IN_AGAIN}`);
    }
  }
  if (!usedAt) {
    await db
      .update(AgentTokenTable)
      .set({ usedAt: new Date(now) })
      .where(eq(AgentTokenTable.hash, hash));
  }
  await db.delete(AgentTokenTable).where(
    and(
      eq(AgentTokenTable.agent, agent),
      lt(AgentTokenTable.created_at, new Date(now - REMEMBERED)),
      or(eq(AgentTokenTable.kind, "access"), isNotNull(AgentTokenTable.usedAt)),
    ),
  );
  return access(agent, ends, hash);
};

/** Somebody removed Hyphen in that program, so its agent ends here too. */
export const leave = async ({ uid: program }: Program, token = "") => {
  const [found] = await db
    .select({ agent: AgentTokenTable.agent })
    .from(AgentTokenTable)
    .where(eq(AgentTokenTable.hash, hashOf(token)));
  if (!found) return undefined;
  const [ended] = await db
    .delete(AgentTable)
    .where(and(eq(AgentTable.uid, found.agent), eq(AgentTable.program, program)))
    .returning({ uid: AgentTable.uid, person: AgentTable.person });
  return ended;
};
