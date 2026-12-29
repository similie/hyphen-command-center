// Lets a test load the app's own files without the app: "$lib/…" and names without ".ts".
// The words stay English, with their values filled in.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const LIB = new URL("../../src/lib/", import.meta.url);
const WORDS = `export const t = (text, { values = {} } = {}) => text
  .replace(/\\{(\\w+), plural, one \\{([^}]*)\\} other \\{([^}]*)\\}\\}/g, (_, name, one, other) =>
    (values[name] === 1 ? one : other).replaceAll("#", values[name]))
  .replace(/\\{(\\w+)\\}/g, (_, name) => values[name]);`;

registerHooks({
  resolve(name, context, next) {
    if (name === "$lib/i18n") return { url: `data:text/javascript,${encodeURIComponent(WORDS)}`, shortCircuit: true };
    if (!name.startsWith("$lib/") && !name.startsWith(".")) return next(name, context);
    const url = name.startsWith("$lib/") ? new URL(name.slice(5), LIB) : new URL(name, context.parentURL);
    const file = [`${url}`, `${url}.ts`, `${url}/index.ts`].find((one) => /\.\w+$/.test(one) && existsSync(fileURLToPath(one)));
    return next(file ?? name, context);
  },
});
