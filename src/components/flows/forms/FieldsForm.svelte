<script lang="ts">
  import { Button, Field, Switch } from "$components/ui";
  import { _t, t, type FlowStep } from "$lib";
  import { highlightChoices } from "$lib/flows/choices";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { contentAt, parsePath, placesIn, readAt } from "$lib/flows/values";
  import { valueWords } from "$lib/flows/words";
  import NameField from "../NameField.svelte";
  import Remove from "../Remove.svelte";
  /** Other names for fields, one by one or by what they mean. */
  let { step }: { step: FlowStep } = $props();

  type Rename = { from?: string; highlight?: string; to?: string };
  const studio = useStudio();
  const rows = $derived((step.settings.rename ?? []) as Rename[]);
  const places = $derived((step.settings.in ?? []) as string[]);
  const set = (rename: Rename[], what?: string) =>
    studio.set(step.id, { rename }, what);
  const change = (i: number, row: Rename, what: string) =>
    set(rows.with(i, row), `rename ${i} ${what}`);

  /** The names in those places, in the messages of all devices. */
  const known = $derived.by(() => {
    const found = new Map<string, unknown>();
    for (const { content } of studio.samples.slice(0, 50)) {
      const here = contentAt(studio.shown, step.id, content, studio.answers);
      for (const place of placesIn(here, places)) {
        const group = readAt(here, place);
        if (!group || typeof group !== "object" || Array.isArray(group)) continue;
        for (const [key, value] of Object.entries(group))
          if (!found.has(key)) found.set(key, value);
      }
    }
    return [...found];
  });
  const left = $derived(
    known.filter(([key]) => !rows.some(({ from }) => from === key)),
  );
  const MEANS = "highlight ";
  const groups = $derived(
    [
      {
        title: $_t("In the message"),
        choices: left.map(([key, value]) => ({
          value: key,
          label: key,
          detail: JSON.stringify(value)?.slice(0, 40),
          code: true,
        })),
      },
      {
        title: $_t("By what it means"),
        choices:
          studio.shown.start.from.kind === "connection"
            ? []
            : highlightChoices(studio.around.highlights, (id) => MEANS + id),
      },
    ].filter(({ choices }) => choices.length),
  );
  const pick = (i: number, picked: string) => {
    const { to } = rows[i];
    if (!picked.startsWith(MEANS)) return change(i, { from: picked, to }, "from");
    const highlight = picked.slice(MEANS.length);
    const name = studio.around.highlights.find(({ id }) => id === highlight)?.name;
    // "Soil temperature" is soil_temperature for most systems.
    const usual = name?.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "");
    change(i, { highlight, to: to || usual }, "from");
  };
  const wrong = $derived(places.some((place) => !parsePath(place.replace(/\*$/, "x"))));
</script>

<Field
  label={$_t("Where the fields are")}
  hint={$_t(
    "payload* stands for payload, payload-1 and so on. Leave it empty for the message itself.",
  )}
  error={wrong ? $_t("Write names from the message, with commas between them.") : ""}
>
  {#snippet children(attributes)}
    <input
      {...attributes}
      class="control font-mono text-[13px]!"
      autocapitalize="off"
      spellcheck="false"
      readonly={!studio.editable}
      value={places.join(", ")}
      onchange={(event) =>
        studio.set(step.id, {
          in: event.currentTarget.value.split(",").map((one) => one.trim()).filter(Boolean),
        })}
    />
  {/snippet}
</Field>

<div class="grid gap-2">
  {#if rows.length}
    <div
      class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] gap-2 text-[13px]/5 text-muted"
      aria-hidden="true"
    >
      <span>{$_t("Field")}</span><span>{$_t("New name")}</span>
    </div>
  {/if}
  {#each rows as row, i (i)}
    <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] items-start gap-2">
      {#if row.highlight}
        <span class="control flex items-center">
          <span class="truncate rounded-md bg-tint px-2 py-0.5 text-sm"
            >{valueWords(`{{ highlight.${row.highlight} }}`, studio.around)}</span
          >
        </span>
      {:else}
        <NameField
          row
          step={step.id}
          label={$_t("Field")}
          value={row.from ?? ""}
          {groups}
          onchange={(from) => change(i, { ...row, from }, "from")}
          onpick={(picked) => pick(i, picked)}
        />
      {/if}
      <input
        class="control min-w-0 font-mono text-[13px]!"
        aria-label={$_t("New name")}
        autocapitalize="off"
        spellcheck="false"
        readonly={!studio.editable}
        value={row.to ?? ""}
        oninput={(event) => change(i, { ...row, to: event.currentTarget.value }, "to")}
      />
      {#if studio.editable}
        <Remove
          label={$_t("Remove {name}", { values: { name: row.from || row.to || t("this field") } })}
          onclick={() => set(rows.toSpliced(i, 1))}
        />
      {/if}
    </div>
  {/each}
  {#if studio.editable}
    <div class="flex flex-wrap gap-2">
      <Button onclick={() => set([...rows, { from: "", to: "" }])}
        >{$_t("Add a field")}</Button
      >
      {#if left.length > 1}
        <Button
          onclick={() =>
            set([
              ...rows.filter(({ from, highlight, to }) => from || highlight || to),
              ...left.map(([key]) => ({ from: key, to: key })),
            ])}
          >{$_t("Add all {count}", { values: { count: left.length } })}</Button
        >
      {/if}
    </div>
  {/if}
</div>

<Switch
  label={$_t("Leave out the other fields")}
  disabled={!studio.editable}
  checked={step.settings.others === "drop"}
  onchange={(drop) => studio.set(step.id, { others: drop ? "drop" : undefined })}
/>
