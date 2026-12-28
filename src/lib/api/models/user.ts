import type { Preferences } from "$lib/preferences";
import { ApiModel } from "../base";
import {
  isUUID,
  type CartItem,
  type ChangedUser,
  type InvitationResponse,
  type PasswordLinkResponse,
  type PeopleList,
  type PeoplePage,
  type LoginResponse,
  type ProductsModel,
  type Registration,
  type SiteConfig,
  type UserModel,
  type UserValidityCheck,
  type UUID,
} from "$lib";

/** A request that was answered with something other than what it asked for. */
export class RequestError extends Error {
  public constructor(
    public readonly status: number,
    message = "",
  ) {
    super(message || `Status ${status}`);
  }
}

export class UserApi extends ApiModel<UserModel> {
  public constructor() {
    super("users");
  }
  private static readonly fieldValidators: Record<
    string,
    (value: string | undefined, user?: Partial<UserModel>) => boolean | string
  > = {
    name: (value) => !!value,
    email: (value) => !!value && value.includes("@"),
    password: (value, user) =>
      (user && user.uid) || (!!value && value.length >= 8),
    username: (value) => !!value && value.length >= 8,
  };

  public async removeFromCart(sku: string): Promise<CartItem[]> {
    const results = await this.delete(this.urlSet(`cart/${sku}`), {
      body: JSON.stringify({}),
    });
    const items = await results.json();
    return items as CartItem[];
  }

  public async addToCart(
    product: ProductsModel,
    qty: number = 1,
    locked: boolean = false,
  ): Promise<CartItem[]> {
    const results = await this.post(this.urlSet(`cart/${product.sku}`), {
      body: JSON.stringify({ qty, locked }),
    });
    const items = await results.json();
    return items as CartItem[];
  }

  public static fieldValidator(
    user: Partial<UserModel>,
    requiredFields: string[] = ["name", "email", "password", "username"],
  ) {
    const required = requiredFields.map((field) => {
      // Use assertion that field is a key of fieldValidators
      const value = user[field as keyof UserModel] as string | undefined;
      const validator =
        UserApi.fieldValidators[field as keyof typeof UserApi.fieldValidators];
      if (validator && !validator(value, user)) {
        return false;
      }
      return true;
    });
    return required.every((r) => r);
  }

  /** The answer, or an error with the reason when it was refused. */
  private async answer<R>(response: Response): Promise<R> {
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new RequestError(
        response.status,
        body?.message || response.statusText,
      );
    }
    return body;
  }

  /** One page of a list on the Users page. A search can also be one id. */
  public async people(list: PeopleList, search = "", page = 1) {
    const query = new URLSearchParams({ list, search, page: String(page) });
    const results = await this.get(this.urlSet(`people?${query}`));
    return this.answer<PeoplePage>(results);
  }

  /** Emails someone a link to join with. */
  public async invite(person: Pick<UserModel, "name" | "email" | "role">) {
    const results = await this.post(this.urlSet(""), this.parseBody(person));
    return this.answer<InvitationResponse>(results);
  }

  public async inviteAgain(uid: UUID) {
    const path = this.urlSet(`invitations/${uid}`);
    return this.answer<InvitationResponse>(
      await this.post(path, this.parseBody({})),
    );
  }

  public async withdraw(uid: UUID) {
    const path = this.urlSet(`invitations/${uid}`);
    return this.answer<{ uid: UUID }>(
      await this.delete(path, this.parseBody({})),
    );
  }

  public async signOutEverywhere(uid: UUID) {
    const path = this.urlSet(`${uid}/sign-out`);
    return this.answer<{ ok: boolean }>(
      await this.post(path, this.parseBody({})),
    );
  }

  public override async update(values: Partial<UserModel>, where: any) {
    const body = this.parseBody({ values, where });
    const results = await this.put(this.urlSet(""), body);
    const [user] = await this.answer<ChangedUser[]>(results);
    return user;
  }

  public override async destroy(where: Partial<UserModel>) {
    const results = await this.delete(this.urlSet(""), this.parseBody(where));
    return this.answer<UserModel[]>(results);
  }

  async profile(userUid: UUID, profile: Partial<UserModel>) {
    const results = await this.patch(
      this.urlSet(`${userUid}/profile`),
      this.parseBody(profile),
    );
    return this.answer<UserModel>(results);
  }

  /** Emails someone a link to choose a new password. */
  async sendPasswordLink(userUid: UUID) {
    const results = await this.post(
      this.urlSet(`${userUid}/reset-password`),
      this.parseBody({}),
    );
    return this.answer<PasswordLinkResponse>(results);
  }

  /** How you see things: colours, times and units. */
  async prefer(chosen: Partial<Preferences>) {
    const path = this.urlSet("preferences");
    return this.answer<Preferences>(
      await this.patch(path, this.parseBody(chosen)),
    );
  }

  /** The first person of a new install. */
  async setUp(
    values: Pick<UserModel, "name" | "email" | "username"> &
      Pick<SiteConfig, "siteName" | "applicationURL"> & {
        code: string;
        password: string;
      },
  ) {
    const path = this.urlSet("account/setup");
    return this.answer<{ success: boolean }>(
      await this.post(path, this.parseBody(values)),
    );
  }

  /** `current` is needed, unless somebody has to choose their first one. */
  async resetPassword(
    userUid: UUID,
    password: string,
    current?: string,
  ): Promise<UserModel> {
    const results = await this.patch(
      this.urlSet(`${userUid}/reset-password`),
      this.parseBody({ password, current }),
    );
    return this.answer<UserModel>(results);
  }

  async resetPublicUserPassword(
    token: string,
    password: string,
  ): Promise<{ ok: boolean; message?: string }> {
    const results = await this.post(
      this.urlSet(`account/password/change`),
      this.parseBody({ password, token }),
    );
    if (!results.ok) {
      throw new RequestError(results.status);
    }
    return results.json();
  }

  async valid(valid: UserValidityCheck, token?: string) {
    const headers: { token?: string } = {};
    if (token) {
      headers.token = token;
    }
    const results = await this.post(this.urlSet("valid"), {
      ...this.parseBody(valid),
      headers,
    });
    return results.json();
  }
  async login(credentials: {
    identifier: string;
    password: string;
  }): Promise<LoginResponse | null> {
    const results = await this.post(this.urlSet("login"), {
      ...this.parseBody(credentials),
      headers: {
        "Content-Type": "application/json",
      },
    });
    // 401 is a wrong name or password, 403 a right one for an account that has
    // to wait, and 429 too many tries.
    if (results.status === 401) {
      return null;
    }
    if (results.ok || [403, 429].includes(results.status)) {
      return results.json();
    }
    throw new RequestError(results.status);
  }
  async logout(): Promise<Response> {
    return this.post(this.urlSet("logout"));
  }

  async startAccount(
    registration: Partial<Registration>,
  ): Promise<{ ok: boolean; message?: string; resend?: string }> {
    const results = await this.post(this.urlSet("account/start"), {
      ...this.parseBody(registration),
      headers: {
        "Content-Type": "application/json",
      },
    });
    return results.json();
  }

  async accountCreate(
    account: Partial<Omit<UserModel, "uid">> & { uid?: string; token?: string },
  ) {
    const results = await this.post(this.urlSet("account/complete"), {
      ...this.parseBody(account),
      headers: {
        "Content-Type": "application/json",
      },
    });
    return this.answer<LoginResponse>(results);
  }

  async maintainSession(): Promise<{ ok: boolean }> {
    console.log("Maintaining session...", this.urlSet("session"));
    const results = await this.get(this.urlSet("session"));
    return results.json();
  }

  /** Asks for another code. Gives back the status of the answer. */
  async resendOtp() {
    const results = await this.post(this.urlSet("account/otp/resend"), {});
    return results.status;
  }

  /** Signs in with the emailed code. Gives back the status of the answer. */
  async validateOtp(code: string) {
    const results = await this.post(this.urlSet("account/otp/verify"), {
      ...this.parseBody({ code }),
      headers: {
        "Content-Type": "application/json",
      },
    });
    return results.status;
  }

  /** From the "password changed" email. Signs everyone out and starts a reset. */
  async undoPasswordChange(token: string) {
    const results = await this.post(
      this.urlSet("account/password/not-me"),
      this.parseBody({ token }),
    );
    return this.answer<{ sent: boolean }>(results);
  }

  async setPasswordReset(
    identifier: string,
  ): Promise<{ ok: boolean; message?: string }> {
    const results = await this.post(this.urlSet("account/password/reset"), {
      ...this.parseBody({ identifier }),
      headers: {
        "Content-Type": "application/json",
      },
    });
    if (!results.ok) {
      throw new RequestError(results.status);
    }
    return results.json();
  }

  async findOne(uid: UUID) {
    if (!isUUID(uid)) {
      throw new Error("Invalid ID");
    }

    const results = await this.get(this.urlSet(`${uid}`));
    return results.json();
  }
}
