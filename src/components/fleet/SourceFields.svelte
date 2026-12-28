<script lang="ts" module>
  import type { HighlightSource } from "$lib";
  import { typedNoReading, readNoReading } from "$lib/highlights";

  /** One source as it is typed. */
  export type SourceDraft = {
    /** Only for the list on the page. */
    row: number;
    /** "profile <id>" or "sensor <id>" */
    from: string;
    key: string;
    label: string;
    scale?: number | null;
    offset?: number | null;
    ask: string;
    noReading: string;
  };

  export const placeOf = ({ from }: Pick<SourceDraft, "from">) => {
    const [kind, id] = from.split(" ");
    return { [kind]: id } as { profile?: string; sensor?: string };
  };
  export const toDraft = (row: number, source: HighlightSource): SourceDraft => ({
    row,
    from: source.sensor
      ? `sensor ${source.sensor}`
      : source.profile
        ? `profile ${source.profile}`
        : "",
    key: source.key,
    label: source.label ?? "",
    scale: source.scale,
    offset: source.offset,
    ask: source.ask ?? "",
    noReading: typedNoReading(source.noReading),
  });
  /** Only what was filled in, so a saved source stays short. */
  export const toSource = (draft: SourceDraft): HighlightSource => {
    const none = readNoReading(draft.noReading);
    return {
      ...placeOf(draft),
      key: draft.key.trim(),
      ...(draft.label.trim() && { label: draft.label.trim() }),
      ...(draft.scale != null && { scale: draft.scale }),
      ...(draft.offset != null && { offset: draft.offset }),
      ...(draft.ask.trim() && { ask: draft.ask.trim() }),
      ...(none.length && { noReading: none }),
    };
  };
</script>

<script lang="ts">
  import { Button, Field } from "$components/ui";
  import { _t } from "$lib";
  import type { Choice } from "$lib/highlights";
  /** Where a highlight comes from: a device profile or a sensor, and which parameter. */
  let {
    draft = $bindable(),
    profiles,
    sensors,
    choices,
    twice = false,
    editable,
    onremove,
  }: {
    draft: SourceDraft;
    profiles: { id: string; name: string }[];
    sensors: { id: string; name: string }[];
    /** What these devices sent last. Nothing while it is being read. */
    choices?: Choice[];
    twice?: boolean;
    editable: boolean;
    onremove: () => void;
  } = $props();
  const id = $props.id();
  const known = $derived(choices?.find(({ key }) => key === draft.key.trim()));
  const hint = $derived.by(() => {
    if (!draft.from || !choices) return "";
    if (!choices.length)
      return $_t("None of these devices has sent anything yet. Type the name.");
    if (!draft.key.trim())
      return $_t("Pick one of the {count} these devices send, or type a name.", {
        values: { count: choices.length },
      });
    return known
      ? $_t("{device} sent {value}", {
          values: { device: known.device, value: String(known.sample) },
        })
      : $_t("Not in the last messages of these devices.");
  });
</script>

<li class="grid gap-4 px-3.5 py-4">
  <div class="grid items-start gap-4 min-[620px]:grid-cols-2">
    <Field label={$_t("Comes from")}>
      {#snippet children(attributes)}
        <select
          {...attributes}
          class="control"
          required
          disabled={!editable}
          bind:value={draft.from}
        >
          <option value="">{$_t("Choose where")}</option>
          {#if profiles.length}
            <optgroup label={$_t("Device profiles")}>
              {#each profiles as profile (profile.id)}
                <option value="profile {profile.id}">{profile.name}</option>
              {/each}
            </optgroup>
          {/if}
          {#if sensors.length}
            <optgroup label={$_t("Sensors")}>
              {#each sensors as sensor (sensor.id)}
                <option value="sensor {sensor.id}">{sensor.name}</option>
              {/each}
            </optgroup>
          {/if}
        </select>
      {/snippet}
    </Field>
    <Field
      label={$_t("Parameter")}
      {hint}
      error={twice ? $_t("This one is in the list twice.") : ""}
    >
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control font-mono"
          list="{id}-choices"
          required
          maxlength="200"
          autocapitalize="off"
          autocomplete="off"
          spellcheck="false"
          disabled={!editable}
          bind:value={draft.key}
        />
        <datalist id="{id}-choices">
          {#each choices ?? [] as choice (choice.key)}
            <option value={choice.key}>{String(choice.sample)}</option>
          {/each}
        </datalist>
      {/snippet}
    </Field>
  </div>
  <details>
    <summary class="cursor-pointer py-1.5 text-[13px]/5 text-muted hover:text-ink"
      >{$_t("Conversion and missing readings")}</summary
    >
    <div class="mt-3 grid items-start gap-4 min-[620px]:grid-cols-2">
      <Field
        label={$_t("Multiply by")}
        hint={$_t("Leave it empty to show the value as it is sent.")}
      >
        {#snippet children(attributes)}
          <input
            {...attributes}
            class="control"
            type="number"
            step="any"
            disabled={!editable}
            bind:value={draft.scale}
          />
        {/snippet}
      </Field>
      <Field label={$_t("Then add")}>
        {#snippet children(attributes)}
          <input
            {...attributes}
            class="control"
            type="number"
            step="any"
            disabled={!editable}
            bind:value={draft.offset}
          />
        {/snippet}
      </Field>
      <Field
        label={$_t("Means there is no reading")}
        hint={$_t(
          "What is sent when a sensor doesn't answer. Several go with commas between them.",
        )}
      >
        {#snippet children(attributes)}
          <input
            {...attributes}
            class="control font-mono"
            disabled={!editable}
            bind:value={draft.noReading}
          />
        {/snippet}
      </Field>
      <Field
        label={$_t("Name here")}
        hint={$_t("Only if it should differ from the name of the highlight.")}
      >
        {#snippet children(attributes)}
          <input
            {...attributes}
            class="control"
            maxlength="100"
            disabled={!editable}
            bind:value={draft.label}
          />
        {/snippet}
      </Field>
      <Field
        label={$_t("What to ask for each device")}
        hint={$_t(
          "If the number to add differs per device, such as the height of a sensor above the ground.",
        )}
      >
        {#snippet children(attributes)}
          <input
            {...attributes}
            class="control"
            maxlength="200"
            disabled={!editable}
            bind:value={draft.ask}
          />
        {/snippet}
      </Field>
    </div>
  </details>
  {#if editable}
    <Button kind="text" class="justify-self-start" onclick={onremove}
      >{$_t("Remove this source")}</Button
    >
  {/if}
</li>
