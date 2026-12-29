<script lang="ts">
  import { Button } from "$components/ui";
  import { _t, t, type FlowStep } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  import NameField from "../NameField.svelte";
  import Remove from "../Remove.svelte";
  import ValueField from "../ValueField.svelte";
  /** Fields to add to the message, and fields to take out. */
  let { step }: { step: FlowStep } = $props();

  type Row = { field: string; value: unknown };
  const studio = useStudio();
  const rows = $derived((step.settings.set ?? []) as Row[]);
  const gone = $derived((step.settings.remove ?? []) as string[]);
  const set = (rows: Row[], what?: string) => studio.set(step.id, { set: rows }, what);
  const drop = (remove: string[], what?: string) =>
    studio.set(step.id, { remove: remove.length ? remove : undefined }, what);

  const kindOf = (value: unknown) =>
    value === null ? "nothing" : typeof value === "number" ? "number" : typeof value === "boolean" ? "yes-no" : "text";
  const START: Record<string, unknown> = { nothing: null, number: 0, "yes-no": true, text: "" };
</script>

{#each rows as row, i (i)}
  {@const change = (next: Partial<Row>, what: string) =>
    set(rows.with(i, { ...row, ...next }), `set ${i} ${what}`)}
  <fieldset class="grid min-w-0 gap-3 rounded-lg border border-hairline p-3">
    <legend class="sr-only">{row.field || $_t("New field")}</legend>
    <div class="flex items-start gap-1">
      <div class="min-w-0 flex-1">
        <NameField
          step={step.id}
          label={$_t("Field")}
          placeholder={$_t("Name of the field")}
          value={row.field}
          onchange={(field) => change({ field }, "field")}
        />
      </div>
      {#if studio.editable}
        <Remove
          label={$_t("Remove {name}", { values: { name: row.field || t("this field") } })}
          onclick={() => set(rows.toSpliced(i, 1))}
        />
      {/if}
    </div>
    <select
      class="control"
      aria-label={$_t("Kind of value")}
      disabled={!studio.editable}
      value={kindOf(row.value)}
      onchange={(event) => change({ value: START[event.currentTarget.value] }, "kind")}
    >
      <option value="text">{$_t("Text, or a value from the message")}</option>
      <option value="number">{$_t("Number")}</option>
      <option value="yes-no">{$_t("Yes or no")}</option>
      <option value="nothing">{$_t("Empty")}</option>
    </select>
    {#if typeof row.value === "number"}
      <input
        class="control"
        type="number"
        step="any"
        aria-label={$_t("Value")}
        disabled={!studio.editable}
        value={row.value}
        oninput={(event) => change({ value: Number(event.currentTarget.value) }, "value")}
      />
    {:else if typeof row.value === "boolean"}
      <select
        class="control"
        aria-label={$_t("Value")}
        disabled={!studio.editable}
        value={String(row.value)}
        onchange={(event) => change({ value: event.currentTarget.value === "true" }, "value")}
      >
        <option value="true">{$_t("Yes (true)")}</option>
        <option value="false">{$_t("No (false)")}</option>
      </select>
    {:else if row.value !== null}
      <ValueField
        step={step.id}
        label={$_t("Value")}
        value={row.value}
        onchange={(value) => change({ value }, "value")}
      />
    {/if}
  </fieldset>
{/each}
{#if gone.length}
  <div class="grid gap-2">
    <p class="text-[13px]/5 text-muted">{$_t("Take out")}</p>
    {#each gone as field, i (i)}
      <div class="flex items-start gap-1">
        <div class="min-w-0 flex-1">
          <NameField
            step={step.id}
            label={$_t("Field to take out")}
            value={field}
            onchange={(next) => drop(gone.with(i, next), `remove ${i}`)}
          />
        </div>
        {#if studio.editable}
          <Remove
            label={$_t("Keep {name}", { values: { name: field || t("this field") } })}
            onclick={() => drop(gone.toSpliced(i, 1))}
          />
        {/if}
      </div>
    {/each}
  </div>
{/if}
{#if studio.editable}
  <div class="flex flex-wrap gap-2">
    <Button onclick={() => set([...rows, { field: "", value: "" }])}
      >{$_t("Add a field")}</Button
    >
    <Button onclick={() => drop([...gone, ""])}>{$_t("Take a field out")}</Button>
  </div>
{/if}
