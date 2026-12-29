import type {
  IConnection,
  Service,
  ServiceAction,
  ServiceField,
  SignIn,
  SignInKind,
} from "$lib/api/ellipsies/types";

/** What a service description means for a form, as in the API. */
export const signInsOf = ({ signIn }: Service): SignIn[] => {
  if (!signIn) return [{ kind: "none" }];
  return Array.isArray(signIn) ? signIn : [signIn];
};
const USUAL: Record<SignInKind, ServiceField[] | undefined> = {
  none: [],
  bearer: [{ key: "token", title: "Token" }],
  basic: [
    { key: "user", title: "User name" },
    { key: "password", title: "Password" },
  ],
  // People name these themselves.
  headers: undefined,
};
export const signInFields = ({ kind, fields }: SignIn) => fields ?? USUAL[kind];
export const SIGN_IN_WORDS: Record<SignInKind, string> = {
  none: "Without signing in",
  bearer: "With a token",
  basic: "With a user name and password",
  headers: "With headers",
};

type Use = "send" | "ask";
export const actionsFor = (service: Service | undefined, use: Use): ServiceAction[] =>
  (service?.actions ?? []).filter(({ uses = ["send"] }) => uses.includes(use));
export const serviceOf = (services: Service[], connection?: Pick<IConnection, "service">) =>
  services.find(({ name }) => name === connection?.service);

/** Whether the other side says anything. The message broker only takes a message. */
export const answersOn = (action?: ServiceAction) => !!action && !action.publish;

/** The host that a connection goes to, for people. */
export const hostOf = (service: Service | undefined, { values }: Pick<IConnection, "values">) => {
  const field = service?.fields?.find(({ kind }) => kind === "address");
  if (field) return String(values[field.key] ?? field.default ?? "");
  const fixed = service?.actions.find(({ request }) => request)?.request?.url;
  return fixed ? (/^https?:\/\/[^/{]+/.exec(fixed)?.[0] ?? "") : "";
};
