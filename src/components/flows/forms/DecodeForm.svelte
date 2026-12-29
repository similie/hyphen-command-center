<script lang="ts">
  import { Button, Field } from "$components/ui";
  import { _t, t, type FlowStep } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  import NameField from "../NameField.svelte";
  import Remove from "../Remove.svelte";
  /** Text inside a message that holds something else: JSON, or bytes. */
  let { step }: { step: FlowStep } = $props();

  type Part = {
    name?: string;
    at?: number;
    type?: string;
    order?: string;
    scale?: number;
    offset?: number;
  };
  const studio = useStudio();
  const off = $derived(!studio.editable);
  const parts = $derived((step.settings.parts ?? []) as Part[]);
  const text = (key: string) => (step.settings[key] ?? "") as string;
  const set = (parts: Part[], what?: string) =>
    studio.set(step.id, { parts: parts.length ? parts : undefined }, what);
  const NUMBERS = ["uint8", "int8", "uint16", "int16", "uint32", "int32", "float", "double"];
  const number = (value: string) => (value.trim() ? Number(value) : undefined);
</script>

<div class="grid gap-1.5">
  <span class="text-[13px]/[18px] text-muted">{$_t("Field to decode")}</span>
  <NameField
    step={step.id}
    label={$_t("Field to decode")}
    value={text("field")}
    onchange={(field) => studio.set(step.id, { field: field || undefined })}
  />
</div>
<Field label={$_t("How it is written")}>
  {#snippet children(attributes)}
    <select
      {...attributes}
      class="control"
      disabled={off}
      value={text("as")}
      onchange={(event) => studio.set(step.id, { as: event.currentTarget.value })}
    >
      <option value="json">{$_t("JSON, as text")}</option>
      <option value="base64">base64</option>
      <option value="hex">hex</option>
    </select>
  {/snippet}
</Field>
{#if text("as") !== "json"}
  <div class="grid gap-3">
    <p class="text-[13px]/5 text-muted">
      {$_t("Numbers in it. Without any, it is read as text.")}
    </p>
    {#each parts as part, i (i)}
      {@const change = (next: Part, what: string) =>
        set(parts.with(i, { ...part, ...next }), `parts ${i} ${what}`)}
      <fieldset class="grid min-w-0 gap-2 rounded-lg border border-hairline p-3">
        <legend class="sr-only">{part.name || $_t("New number")}</legend>
        <div class="flex gap-1">
          <input
            class="control min-w-0 flex-1 font-mono text-[13px]!"
            aria-label={$_t("Name")}
            placeholder={$_t("Name")}
            autocapitalize="off"
            spellcheck="false"
            readonly={off}
            value={part.name ?? ""}
            oninput={(event) => change({ name: event.currentTarget.value }, "name")}
          />
          {#if !off}
            <Remove
              label={$_t("Remove {name}", { values: { name: part.name || t("this number") } })}
              onclick={() => set(parts.toSpliced(i, 1))}
            />
          {/if}
        </div>
        <div class="grid grid-cols-2 gap-2">
          <Field label={$_t("From byte")}>
            {#snippet children(attributes)}
              <input
                {...attributes}
                class="control"
                type="number"
                min="0"
                disabled={off}
                value={part.at ?? ""}
                oninput={(event) => change({ at: number(event.currentTarget.value) }, "at")}
              />
            {/snippet}
          </Field>
          <Field label={$_t("Kind of number")}>
            {#snippet children(attributes)}
              <select
                {...attributes}
                class="control"
                disabled={off}
                value={part.type ?? ""}
                onchange={(event) => change({ type: event.currentTarget.value }, "type")}
              >
                {#each NUMBERS as one (one)}<option value={one}>{one}</option>{/each}
              </select>
            {/snippet}
          </Field>
          <Field label={$_t("Times")}>
            {#snippet children(attributes)}
              <input
                {...attributes}
                class="control"
                type="number"
                step="any"
                placeholder="1"
                disabled={off}
                value={part.scale ?? ""}
                oninput={(event) => change({ scale: number(event.currentTarget.value) }, "scale")}
              />
            {/snippet}
          </Field>
          <Field label={$_t("Plus")}>
            {#snippet children(attributes)}
              <input
                {...attributes}
                class="control"
                type="number"
                step="any"
                placeholder="0"
                disabled={off}
                value={part.offset ?? ""}
                oninput={(event) => change({ offset: number(event.currentTarget.value) }, "offset")}
              />
            {/snippet}
          </Field>
        </div>
        {#if !part.type?.endsWith("8")}
          <select
            class="control"
            aria-label={$_t("Order of the bytes")}
            disabled={off}
            value={part.order ?? "big"}
            onchange={(event) => change({ order: event.currentTarget.value }, "order")}
          >
            <option value="big">{$_t("Highest byte first")}</option>
            <option value="little">{$_t("Lowest byte first")}</option>
          </select>
        {/if}
      </fieldset>
    {/each}
    {#if !off}
      <div>
        <Button
          onclick={() => set([...parts, { name: "", at: 0, type: "uint16", order: "big" }])}
          >{$_t("Add a number")}</Button
        >
      </div>
    {/if}
  </div>
{/if}
<div class="grid gap-1.5">
  <span class="text-[13px]/[18px] text-muted">{$_t("Where the result goes")}</span>
  <NameField
    step={step.id}
    label={$_t("Where the result goes")}
    placeholder={text("field") || $_t("The same field")}
    value={text("to")}
    onchange={(to) => studio.set(step.id, { to: to || undefined })}
  />
</div>
