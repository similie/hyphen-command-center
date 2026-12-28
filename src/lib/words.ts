import { t } from "$lib/i18n";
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

/** "Devices at Bali" */
export const scopeWords = ({ on, name }: { on: string; name?: string }) => {
  const values = { name };
  if (on === "system") return t("All devices");
  if (on === "site")
    return name ? t("Devices at {name}", { values }) : t("A site that was deleted");
  if (on === "sensor")
    return name
      ? t("Devices with {name}", { values })
      : t("A sensor that was deleted");
  if (on === "device")
    return name ? t("Only {name}", { values }) : t("A device that was deleted");
  return t("Not running. Save it once to run it on all devices.");
};
