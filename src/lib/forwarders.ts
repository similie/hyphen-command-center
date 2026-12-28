import type {
  ForwarderTarget,
  ForwarderTargetTemplates,
  IForwarders,
  IForwarderTemplate,
  ParameterToForwardDetails,
} from "$lib/api/ellipsies/types";

type Named = { id?: unknown; name: string };
type Forwarder = Pick<IForwarders, "owner" | "ownedBy">;
export type Scope = "system" | "site" | "sensor" | "device";
export const SCOPES: Scope[] = ["system", "site", "sensor", "device"];

/** What a forwarder runs on. The API doesn't run one without an owner. */
export const scopeOf = (
  { owner, ownedBy }: Forwarder,
  names: Record<"site" | "sensor" | "device", Named[]>,
): { on: Scope | "nowhere"; name?: string } => {
  if (!owner || !SCOPES.includes(ownedBy as Scope)) return { on: "nowhere" };
  const on = ownedBy as Scope;
  if (on === "system") return { on };
  return { on, name: names[on].find(({ id }) => id === owner)?.name };
};

/** The forwarders that run on one device: its own, and those it gets. */
export const forDevice = <T extends Forwarder>(
  all: T[],
  device: { id?: unknown; site?: string | null },
  sensors: string[],
) => {
  const owners: Record<Scope, (owner: string) => boolean> = {
    device: (owner) => owner === device.id,
    site: (owner) => owner === device.site,
    sensor: (owner) => sensors.includes(owner),
    system: () => true,
  };
  const mine = all.filter(
    ({ owner, ownedBy }) => owner && owners[ownedBy as Scope]?.(owner),
  );
  return {
    own: mine.filter(({ ownedBy }) => ownedBy === "device"),
    others: mine.filter(({ ownedBy }) => ownedBy !== "device"),
  };
};

/** The topic of one message, for every device: "Hy/Post/Air/+". */
export const patternOf = (topic: string, identity: string) =>
  topic
    .split("/")
    .map((part) => (part === identity ? "+" : part))
    .join("/");

export const targetName = (target: ForwarderTargetTemplates) =>
  target.kind === "mqtt" ? "MQTT" : `HTTP ${target.method ?? "POST"}`;
export const targetAddress = (target: ForwarderTargetTemplates) =>
  target.kind === "mqtt" ? target.topicTemplate : target.urlTemplate;

const PARTS = ["headers", "bodyTemplate", "payloadTemplate"] as const;
type Part = (typeof PARTS)[number];
type Parts = Partial<Record<Part, ParameterToForwardDetails[]>>;

/** Older templates say "type", and kept the values of MQTT under another name. */
export const tidyTarget = (saved: ForwarderTargetTemplates) => {
  const { type, name: _name, ...target } = saved as ForwarderTargetTemplates &
    Parts & { type?: string; name?: string };
  const kind = target.kind ?? type;
  if (kind !== "mqtt") return { ...target, kind } as ForwarderTargetTemplates;
  const { bodyTemplate, payloadTemplate, ...rest } = target;
  return {
    ...rest,
    kind,
    payloadTemplate: payloadTemplate?.length
      ? payloadTemplate
      : (bodyTemplate ?? []),
  } as ForwarderTargetTemplates;
};

type Template = Pick<IForwarderTemplate, "targets">;
const partsOf = (target: ForwarderTargetTemplates) =>
  PARTS.flatMap((part) => {
    const details = (target as Parts)[part];
    return details ? [{ part, details }] : [];
  });
const placeOf = (target: number, part: Part, key: string) =>
  `${target}.${part}.${key}`;

export type Asked = {
  /** Where the value goes: "0.headers.token". */
  place: string;
  target: number;
  part: Part;
  key: string;
  /** The template knows it already. */
  fixed?: string;
};
/** The values that a forwarder needs for its template. */
export const asksFor = (template?: Template): Asked[] =>
  (template?.targets ?? []).map(tidyTarget).flatMap((saved, target) =>
    partsOf(saved).flatMap(({ part, details }) =>
      details.map(({ key, derived, value }) => ({
        place: placeOf(target, part, key),
        target,
        part,
        key,
        ...(!derived && value && { fixed: value }),
      })),
    ),
  );

/** The targets of a forwarder: those of its template, with the ids of its own values. */
export const targetsFor = (template: Template, ids: Record<string, string>) =>
  template.targets.map(tidyTarget).map((saved, target) => ({
    ...saved,
    ...Object.fromEntries(
      partsOf(saved).map(({ part, details }) => [
        part,
        details.flatMap(({ key }) => ids[placeOf(target, part, key)] ?? []),
      ]),
    ),
  })) as ForwarderTarget[];
