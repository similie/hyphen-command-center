import type { HighlightSource, IHighlight } from "$lib/api/ellipsies/types";

type Named = { id?: unknown; name: string };

/** What a source is called: the name of its profile or sensor. */
export const sourceName = (
  source: Pick<HighlightSource, "profile" | "sensor">,
  profiles: Named[],
  sensors: Named[],
) =>
  source.sensor
    ? sensors.find(({ id }) => id === source.sensor)?.name
    : profiles.find(({ id }) => id === source.profile)?.name;

/** The highlights that come from one sensor or one profile. */
export const highlightsFrom = (
  highlights: IHighlight[],
  from: "sensor" | "profile",
  id: string,
) =>
  highlights.flatMap((highlight) =>
    highlight.sources
      .filter((source) => source[from] === id)
      .map((source) => ({ highlight, source })),
  );
