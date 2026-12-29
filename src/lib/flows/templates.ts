import type { FlowDocument, FlowTemplate } from "$lib/api/ellipsies/types";
import { t } from "$lib/i18n";
import { tidy } from "./drawing";

/** The services that a template sends to or asks. Each needs a connection. */
export const servicesIn = ({ document }: FlowTemplate): string[] => [
  ...new Set(
    document.steps
      .filter(({ kind }) => kind === "send" || kind === "ask")
      .map(({ settings }) => String(settings.connection)),
  ),
];

/** The drawing with these connections, by the name of their service. */
export const drawingFrom = (
  { document }: FlowTemplate,
  connections: Record<string, string>,
): FlowDocument =>
  tidy({
    ...document,
    steps: document.steps.map((step) => {
      const connection = connections[String(step.settings.connection)];
      return {
        ...step,
        ...(step.title && { title: t(step.title) }),
        settings: { ...step.settings, ...(connection && { connection }) },
      };
    }),
  });

/** "Parabl", or "Parabl 2" when there is one already. */
export const freeName = (name: string, taken: string[]) => {
  const used = new Set(taken.map((one) => one.toLowerCase()));
  for (let i = 1; ; i++) {
    const next = i > 1 ? `${name} ${i}` : name;
    if (!used.has(next.toLowerCase())) return next;
  }
};
