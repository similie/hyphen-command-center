import type { IHighlight } from "$lib/api/ellipsies/types";
import { t } from "$lib/i18n";
import { contentAt, fieldsAt, foundBefore, readAt, reference, type Sample } from "./values";
import type { Studio } from "./studio.svelte";

/** The values that a step can use, for the list below a field. */
const shorten = (value: unknown) => {
  if (value === undefined) return "";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
};
export const highlightChoices = (highlights: IHighlight[], write: (id: string) => string) =>
  highlights.map(({ id, name, unit }) => ({
    value: write(id as string),
    label: name,
    detail: unit,
  }));

export const NO_FIELDS = () =>
  t("No device has sent a message for this flow yet. Write the name yourself.");

/** References: `{{ message.payload.t }}`. */
export const valueChoices = (studio: Studio, id: string) => {
  const { shown, samples, answers, around } = studio;
  const { kind: source } = shown.start.from;
  const [sample] = samples;
  const about = (path: string, label: string, detail?: unknown) => ({
    value: reference(path),
    label,
    detail: shorten(detail),
  });
  return [
    {
      title: t("In the message"),
      choices: [
        about("message", t("The whole message")),
        ...fieldsAt(shown, id, samples, answers).map(({ path, value }) => ({
          ...about(`message${path.startsWith("[") ? "" : "."}${path}`, path, value),
          code: true,
        })),
      ],
    },
    {
      title: t("By what it means"),
      // They say what a device means, not another system.
      choices:
        source === "connection"
          ? []
          : highlightChoices(around.highlights, (one) => reference(`highlight.${one}`)),
    },
    {
      title: t("Found by earlier steps"),
      choices: foundBefore(shown, id).flatMap(({ name, kind }) =>
        kind === "remember"
          ? [
              about(`found.${name}.value`, name, t("the last value")),
              about(`found.${name}.at`, t("{name}, when", { values: { name } })),
            ]
          : [about(`found.${name}`, name)],
      ),
    },
    {
      title: t("About the device"),
      choices: [
        about("device.name", t("Name of the device"), sample?.device),
        about("device.identity", t("Identity of the device")),
        about("device.site.name", t("Name of its site")),
        about("device.profile.name", t("Name of its profile")),
        about("device.lat", t("Latitude")),
        about("device.lng", t("Longitude")),
        about("device.elevation", t("Elevation")),
      ],
    },
    {
      title: t("About this message"),
      choices: [
        about("received.at", t("When it came in"), sample?.at),
        about("received.topic", t("Topic"), sample?.topic),
      ],
    },
  ].filter(({ choices }) => choices.length);
};
/** Places in the message, without the braces. */
export const fieldChoices = (studio: Studio, id: string) => {
  const choices = fieldsAt(studio.shown, id, studio.samples, studio.answers).map(({ path, value }) => ({
    value: path,
    label: path,
    detail: shorten(value),
    code: true,
  }));
  return choices.length ? [{ title: t("In the message"), choices }] : [];
};
/** What a reference is in the newest message, as far as that is known here. */
export const newestOf = (studio: Studio, id: string, asked: string | undefined) => {
  if (!asked?.startsWith("message.") && !asked?.startsWith("message[")) return undefined;
  const found = studio.samples.map((sample: Sample) => ({
    sample,
    value: readAt({ message: contentAt(studio.shown, id, sample.content, studio.answers) }, asked),
  })).find(({ value }) => value !== undefined);
  return found && { value: shorten(found.value), device: found.sample.device };
};
