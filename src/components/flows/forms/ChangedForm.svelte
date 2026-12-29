<script lang="ts">
  import { Button, Field } from "$components/ui";
  import { _t, type FlowStep } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  import TimeField from "../TimeField.svelte";
  import ValueField from "../ValueField.svelte";
  /** What has to be different from the last message that went on. */
  let { step }: { step: FlowStep } = $props();
  const studio = useStudio();
  const values = $derived((step.settings.values ?? []) as unknown[]);
  const set = (values: unknown[], what?: string) =>
    studio.set(step.id, { values: values.length ? values : undefined }, what);
</script>

<p class="text-[13px]/5 text-muted">
  {values.length
    ? $_t("A message goes on when one of these is different.")
    : $_t("A message goes on when anything in it is different. Most messages have a time in them, so choose the values that matter.")}
</p>
{#each values as value, i (i)}
  <ValueField
    step={step.id}
    label={$_t("Value {number}", { values: { number: i + 1 } })}
    {value}
    onchange={(next) => set(values.with(i, next), `values ${i}`)}
    onremove={() => set(values.toSpliced(i, 1))}
  />
{/each}
{#if studio.editable}
  <div>
    <Button onclick={() => set([...values, ""])}>{$_t("Add a value")}</Button>
  </div>
{/if}
{#if values.length}
  <Field
    label={$_t("By at least")}
    hint={$_t("Optional, for numbers. Smaller changes are left out.")}
  >
    {#snippet children(attributes)}
      <input
        {...attributes}
        class="control"
        type="number"
        min="0"
        step="any"
        disabled={!studio.editable}
        value={step.settings.difference ?? ""}
        oninput={(event) =>
          studio.set(step.id, {
            difference: event.currentTarget.value ? Number(event.currentTarget.value) : undefined,
          })}
      />
    {/snippet}
  </Field>
{/if}
<TimeField
  label={$_t("Send one anyway after")}
  hint={$_t("Optional. Then the other side knows that the device still works.")}
  seconds={typeof step.settings.minutes === "number" ? step.settings.minutes * 60 : undefined}
  onchange={(seconds) =>
    studio.set(step.id, { minutes: seconds === undefined ? undefined : seconds / 60 })}
/>
<ValueField
  step={step.id}
  label={$_t("Compare separately for each")}
  hint={$_t("Optional. It always compares within one device. Choose a value here when a device sends for several things, such as channels.")}
  value={step.settings.group ?? ""}
  onchange={(group) => studio.set(step.id, { group: group || undefined })}
/>
