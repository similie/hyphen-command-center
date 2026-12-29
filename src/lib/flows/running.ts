import { FlowVersionModel } from "$lib/api/ellipsies/models";
import type { FlowDocument, IFlow, IFlowVersion } from "$lib/api/ellipsies/types";

/** The versions that run, by their id. */
export const runningOf = async (flows: IFlow[]) => {
  const ids = flows.flatMap(({ version }) => version ?? []);
  const found = await Promise.all(
    ids.map((id) => new FlowVersionModel().find({ id }).fetchOne()),
  );
  return new Map(
    found.flatMap((one) => (one ? [[one.id as string, one]] : [])),
  ) as Map<string, IFlowVersion>;
};
const uses = (connection: unknown, document?: FlowDocument) =>
  !!document?.steps.some(({ settings }) => settings.connection === connection);
/** The flows with a connection, in what runs or in what somebody is drawing. */
export const flowsWith = (
  connection: unknown,
  flows: IFlow[],
  running: Map<string, IFlowVersion>,
) =>
  flows.filter(
    ({ draft, version }) =>
      uses(connection, draft) ||
      uses(connection, running.get(version as string)?.document),
  );
