import type {
  IConnection,
  Service,
  SignInKind,
} from "$lib/api/ellipsies/types";
import { ConnectionModel } from "$lib/api/ellipsies/models";
import { signInFields, signInsOf } from "./services";

/**
 * A connection while somebody fills it in. What it asks for follows from the
 * description of its service. What signs in goes to the API once and never
 * comes back.
 */
export class Connecting {
  public name = $state("");
  public values = $state<Record<string, any>>({});
  public secrets = $state<Record<string, string>>({});
  /** For a service where people name them themselves. */
  public headers = $state<{ key: string; value: string }[]>([]);
  /** Headers that are saved and have to go. */
  public gone = $state<string[]>([]);
  private kind = $state<SignInKind>();

  public constructor(
    public readonly service: Service,
    private readonly old?: IConnection,
    /** When somebody writes no name. */
    private readonly usual = service.title,
  ) {
    this.name = old?.name ?? "";
    this.values = { ...old?.values };
    this.kind = old?.signIn;
  }

  public get signIns() {
    return signInsOf(this.service);
  }
  public get signIn() {
    return this.signIns.find(({ kind }) => kind === this.kind) ?? this.signIns[0];
  }
  public get fields() {
    return signInFields(this.signIn);
  }
  /** Saved under this way to sign in. After another choice they don't count. */
  public get kept() {
    const { old, gone } = this;
    return old && this.signIn.kind === old.signIn
      ? old.secrets.filter((key) => !gone.includes(key))
      : [];
  }
  public signInWith(kind: SignInKind) {
    this.kind = kind;
    this.secrets = {};
    this.headers = kind === "headers" ? [{ key: "", value: "" }] : [];
  }

  private given() {
    const { old, signIn, fields } = this;
    const values = (this.service.fields ?? []).flatMap((field) => {
      const value = this.values[field.key] ?? field.default;
      return value === undefined || value === "" ? [] : [[field.key, value]];
    });
    const written = fields
      ? Object.entries(this.secrets).filter(([, value]) => value)
      : this.headers
          .filter(({ key, value }) => key.trim() && value)
          .map(({ key, value }) => [key.trim(), value]);
    const removed = fields ? [] : this.gone.map((key) => [key, null]);
    const changed =
      !old || written.length || removed.length || signIn.kind !== old.signIn;
    return {
      name: this.name.trim() || this.usual,
      values: Object.fromEntries(values),
      signIn: signIn.kind,
      ...(changed && { secrets: Object.fromEntries([...removed, ...written]) }),
    };
  }
  public save(): Promise<IConnection> {
    const api = new ConnectionModel();
    return this.old
      ? api.write(this.given(), this.old.id as string)
      : api.write({ service: this.service.name, ...this.given() });
  }
}
