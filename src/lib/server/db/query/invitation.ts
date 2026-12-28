import {
  isEmail,
  UserRoles,
  type InvitationResponse,
  type Registration,
  type SiteConfig,
  type UserModel,
  type UUID,
} from "$lib";
import { SystemEmail } from "$lib/server/email";
import { error } from "@sveltejs/kit";
import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { validate } from "uuid";
import { RegistrationTable, UserTable } from "../schema";
import { ModelQuery } from "./model-query";
import { UserQuery } from "./user";

const DAYS = 7;
const PATH = "/account/invitation";

/** The database only has this, so nobody can read a link out of it. */
const hashOf = (secret: string) =>
  createHash("sha256").update(secret).digest("hex");
/** People type addresses in capitals or not, and it is the same mailbox. */
export const sameEmail = (
  column: typeof UserTable.email | typeof RegistrationTable.email,
  email: string,
) => eq(sql`lower(${column})`, email.toLowerCase());

/** Not used yet, and not withdrawn. The link may have run out. */
const OPEN = and(
  eq(RegistrationTable.active, true),
  isNotNull(RegistrationTable.linkHash),
);

/**
 * Invitations. They are registrations with a role and the secret of a link.
 * Their id is in the list of people, so an id alone never opens one.
 */
export class InvitationQuery extends ModelQuery<Registration> {
  public constructor() {
    super(RegistrationTable);
  }

  /** The open ones that someone sent. */
  public static openFrom(uid: UUID) {
    return and(OPEN, eq(RegistrationTable.invitedBy, uid));
  }

  private newLink(url: string) {
    const secret = randomBytes(32).toString("base64url");
    return {
      link: `${url.replace(/\/$/, "")}${PATH}/${secret}`,
      values: {
        linkHash: hashOf(secret),
        expiresAt: new Date(Date.now() + DAYS * 24 * 60 * 60_000),
        emailSent: new Date(),
      },
    };
  }

  private async send(
    editor: UserModel,
    { uid, email, role }: Registration,
    link: string,
    config: SiteConfig,
  ): Promise<InvitationResponse> {
    const sent = !!(await SystemEmail.send(email, {
      templateName: "account",
      data: { config, href: link, role: role!, invitedBy: editor.name },
    }));
    return { uid, sent, ...UserQuery.linkFor(editor, sent, link) };
  }

  /** Asks someone to join. They choose their own username and password. */
  public async invite(
    editor: UserModel,
    body: unknown,
    config: SiteConfig,
    url: string,
  ) {
    const { name, email: typed, role } = (body ?? {}) as Record<string, unknown>;
    const email = typeof typed === "string" ? typed.trim().toLowerCase() : "";
    if (typeof name !== "string" || !name.trim() || name.length > 150) {
      throw error(400, "Fill in a name");
    }
    if (!isEmail(email) || email.length > 150) {
      throw error(400, "Fill in an email address");
    }
    if (
      !Number.isInteger(role) ||
      (role as number) < UserRoles.USER ||
      (role as number) > UserRoles.ADMIN
    ) {
      throw error(400, "Choose a role");
    }
    UserQuery.checkRole(editor, role as UserRoles);
    if (await this.db.$count(UserTable, sameEmail(UserTable.email, email))) {
      throw error(409, "Someone with this email address is here already");
    }
    const invited = and(OPEN, sameEmail(RegistrationTable.email, email));
    if (await this.db.$count(RegistrationTable, invited)) {
      throw error(409, "This email address is invited already");
    }
    const { link, values } = this.newLink(url);
    const invitation = await this.createOne({
      ...values,
      name: name.trim(),
      email,
      role: role as UserRoles,
      invitedBy: editor.uid,
    });
    return this.send(editor, invitation!, link, config);
  }

  /** The invitation an editor wants to change, if the editor may. */
  private async invitationFor(editor: UserModel, uid: unknown) {
    const [found] =
      typeof uid === "string" && validate(uid)
        ? await this.db
            .select()
            .from(RegistrationTable)
            .where(and(OPEN, eq(RegistrationTable.uid, uid)))
        : [];
    if (!found) {
      throw error(404, "This invitation was used or withdrawn");
    }
    UserQuery.checkRole(editor, found.role!);
    return found as Registration;
  }

  /** Sends a new link, for another 7 days. The earlier one stops working. */
  public async again(
    editor: UserModel,
    uid: unknown,
    config: SiteConfig,
    url: string,
  ) {
    const invitation = await this.invitationFor(editor, uid);
    const { link, values } = this.newLink(url);
    const changed = await this.update(values, {
      uid: invitation.uid,
      active: true,
    });
    if (!changed.length) {
      throw error(404, "This invitation was used or withdrawn");
    }
    return this.send(editor, invitation, link, config);
  }

  public async withdraw(editor: UserModel, uid: unknown) {
    const invitation = await this.invitationFor(editor, uid);
    await this.destroy({ uid: invitation.uid, active: true });
    return { uid: invitation.uid };
  }

  private usable(secret: unknown) {
    return typeof secret === "string" && secret.length < 200
      ? and(
          OPEN,
          eq(RegistrationTable.linkHash, hashOf(secret)),
          gt(RegistrationTable.expiresAt, new Date()),
        )
      : undefined;
  }

  /** The invitation behind a link that still works. */
  public async findBySecret(secret: unknown) {
    const usable = this.usable(secret);
    if (!usable) return undefined;
    const [found] = await this.db.select().from(RegistrationTable).where(usable);
    return found as Registration | undefined;
  }

  /** Uses a link up. Of several requests at once, one succeeds. */
  public async claim(secret: unknown) {
    const usable = this.usable(secret);
    if (!usable) return false;
    const claimed = await this.db
      .update(RegistrationTable)
      .set({ active: false, usedAt: new Date() })
      .where(usable)
      .returning({ uid: RegistrationTable.uid });
    return claimed.length === 1;
  }

  /** Somebody has an account now, so nothing else for them stays open. */
  public async closeOthers(email: string, uid: UUID) {
    await this.db
      .delete(RegistrationTable)
      .where(
        and(
          eq(RegistrationTable.active, true),
          sameEmail(RegistrationTable.email, email),
          sql`${RegistrationTable.uid} <> ${uid}`,
        ),
      );
  }

  /** Whether an address has an account, however it is typed. */
  public async hasAccount(email: string) {
    return (await this.db.$count(UserTable, sameEmail(UserTable.email, email))) > 0;
  }
}
