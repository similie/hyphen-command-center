import type { ICommandDescription } from "$lib/api/ellipsies/types";
import type { Adjustable } from "../highlights.ts";
import type { Checked, Known } from "./check.ts";
import type { FieldStatus } from "./link.ts";

/** What somebody did at a device. The API has the same in models/types/visit.ts. */
export type VisitCall = {
  kind: "call";
  name: string;
  value?: string;
  answer: string | null;
};
export type VisitOffset = {
  kind: "offset";
  key: string;
  parameter: string;
  label: string;
  unit?: string;
  from: number | null;
  to: number;
  read?: number;
  /** Decided by the server: somebody's newer value stays. */
  saved?: boolean;
  now?: number;
};
export type VisitChange = VisitCall | VisitOffset;
export type VisitBody = {
  id: string;
  device: string;
  startedAt: string;
  endedAt: string;
  note: string | null;
  checks: {
    ready: boolean;
    version?: string;
    status: Record<string, string | number | boolean>;
    readings: { label: string; value: number | null; unit?: string }[];
  };
  changes: VisitChange[];
};
/** As the server keeps it. */
export type Visit = VisitBody & {
  person: string;
  personName: string;
  sentAt: string;
};

/** A visit that is going on. The phone keeps it, in case the app gets closed. */
export type OpenVisit = {
  id: string;
  device: string;
  name: string;
  startedAt: number;
  changes: VisitChange[];
};

export const startVisit = (
  { device }: Known,
  id: string,
  now: number,
): OpenVisit => ({
  id,
  device: device.id as string,
  name: device.name,
  startedAt: now,
  changes: [],
});

/** Nobody described it, so its value could be a password too. */
const mayKeep = (about?: Pick<ICommandDescription, "input">) =>
  !!about && !about.input.secret;

export const noteCall = (
  visit: OpenVisit,
  call: {
    name: string;
    value?: string;
    /** Nothing when the link ended before the device answered. */
    answer: unknown;
    about?: Pick<ICommandDescription, "input">;
  },
) => {
  const { name, value, answer, about } = call;
  visit.changes.push({
    kind: "call",
    name,
    ...(value && mayKeep(about) && { value }),
    answer: answer === null || answer === undefined ? null : String(answer),
  });
};

/** What has to be added, so that the sensor says what somebody reads right now. */
export const offsetFrom = (
  { raw, scale, decimals }: Pick<Adjustable, "raw" | "scale" | "decimals">,
  read: number,
) => {
  if (raw === null || !Number.isFinite(read)) return undefined;
  // Finer than what is shown, so that rounding twice doesn't show.
  return Number((read - raw * scale).toFixed(Math.min(decimals + 2, 10)));
};

export const noteOffset = (
  visit: OpenVisit,
  { key, parameter, label, unit, own }: Adjustable,
  read: number,
  to: number,
) => {
  visit.changes.push({
    kind: "offset",
    key,
    parameter,
    label,
    ...(unit && { unit }),
    from: own,
    to,
    read,
  });
};

const isPlain = (value: unknown): value is string | number | boolean =>
  ["string", "number", "boolean"].includes(typeof value);

export const finishVisit = (
  visit: OpenVisit,
  end: {
    note: string;
    at: number;
    status?: FieldStatus;
    version?: string;
    /** Nothing when the link ended before the device said anything. */
    checked?: Checked;
  },
): VisitBody => ({
  id: visit.id,
  device: visit.device,
  startedAt: new Date(visit.startedAt).toISOString(),
  endedAt: new Date(Math.max(visit.startedAt, end.at)).toISOString(),
  note: end.note.trim() || null,
  checks: {
    ready: end.checked?.ready ?? false,
    ...(end.version && { version: end.version }),
    status: Object.fromEntries(
      Object.entries(end.status ?? {}).filter(([, value]) => isPlain(value)),
    ) as VisitBody["checks"]["status"],
    readings: (end.checked?.readings ?? []).map(
      ({ label, value, unit, decimals }) => ({
        label,
        value: value === null ? null : Number(value.toFixed(decimals)),
        ...(unit && { unit }),
      }),
    ),
  },
  changes: visit.changes,
});
