// What a profile keeps about flashing, as rows of a form and back.

/** Kinds the flash form can ask for. Empty has a default, but isn't asked for. */
export const SETTING_KINDS = [
  "string",
  "password",
  "number",
  "boolean",
  "array",
  "object",
];

type Raw = { raw: unknown; text: string; kind?: string };
export type Pair = { key: string; text: string; was?: Raw };
export type Setting = Pair & { kind: string };

const inText = (value: unknown) =>
  value === undefined || value === null
    ? ""
    : typeof value === "string"
      ? value
      : JSON.stringify(value);

/** What was typed, as the kind of value it was meant to be. */
export const valueOf = (text: string, kind: string) => {
  if (kind === "string" || kind === "password") return text;
  if (kind === "number")
    return Number.isFinite(Number(text)) ? Number(text) : text;
  if (kind === "boolean") return text === "true";
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};
const isAsItWas = ({ text, was }: Pair, kind?: string) =>
  !!was && was.text === text && was.kind === kind;

export const settingsOf = (
  schema: Record<string, any> = {},
  defaults: Record<string, any> = {},
): Setting[] =>
  [...new Set([...Object.keys(schema), ...Object.keys(defaults)])].map(
    (key) => {
      const kind = String(schema[key] ?? "");
      const text = inText(defaults[key]);
      return {
        key,
        kind,
        text,
        ...(key in defaults && { was: { raw: defaults[key], text, kind } }),
      };
    },
  );

export const withSettings = (rows: Setting[]) => {
  const configSchema: Record<string, string> = {};
  const defConfigSchema: Record<string, unknown> = {};
  for (const row of rows) {
    const key = row.key.trim();
    if (!key) continue;
    if (row.kind) configSchema[key] = row.kind;
    if (isAsItWas(row, row.kind)) defConfigSchema[key] = row.was!.raw;
    else if (row.text !== "")
      defConfigSchema[key] = valueOf(row.text, row.kind);
  }
  return { configSchema, defConfigSchema };
};

export const rowsOf = (values: Record<string, any> = {}): Pair[] =>
  Object.entries(values ?? {}).map(([key, raw]) => {
    const text = inText(raw);
    return { key, text, was: { raw, text } };
  });

export const objectOf = (rows: Pair[]) =>
  Object.fromEntries(
    rows
      .filter(({ key }) => key.trim())
      .map((row) => [
        row.key.trim(),
        isAsItWas(row) ? row.was!.raw : row.text,
      ]),
  );

/** The rows whose name is taken by an earlier one. */
export const twiceIn = (rows: { key: string }[]) => {
  const names = rows.map(({ key }) => key.trim());
  return names.flatMap((name, i) =>
    name && names.indexOf(name) !== i ? [i] : [],
  );
};

export const inHex = (address: number) => `0x${address.toString(16)}`;

/** Flash addresses are 32 bits at most. */
export const addressIn = (text: string) => {
  const found = /^(?:0x)?([0-9a-f]{1,8})$/i.exec(text.trim());
  return found ? parseInt(found[1], 16) : undefined;
};
