<script lang="ts">
  import { Choices, Field } from "$components/ui";
  import { _t, type FlowStep } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  import TimeField from "../TimeField.svelte";
  /** Wait, pace and collect: when a message goes on. */
  let { step }: { step: FlowStep } = $props();
  const studio = useStudio();
  const words = $derived(
    {
      wait: [$_t("Wait for"), ""],
      pace: [$_t("One message in"), ""],
      collect: [$_t("Collect for"), $_t("Then they go on as one list, the oldest first.")],
    }[step.kind as "wait" | "pace" | "collect"],
  );
</script>

<TimeField
  label={words[0]}
  hint={words[1]}
  seconds={step.settings.seconds}
  onchange={(seconds) => studio.set(step.id, { seconds })}
/>
{#if step.kind === "collect"}
  <Field
    label={$_t("Or until there are this many")}
    hint={$_t("Optional, up to 1000.")}
  >
    {#snippet children(attributes)}
      <input
        {...attributes}
        class="control"
        type="number"
        min="2"
        max="1000"
        disabled={!studio.editable}
        value={step.settings.count ?? ""}
        oninput={(event) =>
          studio.set(step.id, {
            count: event.currentTarget.value ? Number(event.currentTarget.value) : undefined,
          })}
      />
    {/snippet}
  </Field>
{/if}
{#if step.kind !== "wait"}
  <Choices
    legend={$_t("Counted")}
    disabled={!studio.editable}
    value={(step.settings.per as string) ?? "device"}
    choices={[
      { value: "device", label: $_t("For each device") },
      { value: "flow", label: $_t("For all together") },
    ]}
    inRow
    onchange={(per) => studio.set(step.id, { per })}
  />
{/if}
{#if step.kind === "pace"}
  <Choices
    legend={$_t("The others")}
    disabled={!studio.editable}
    value={(step.settings.others as string) ?? "wait"}
    choices={[
      { value: "wait", label: $_t("Wait for their turn") },
      { value: "drop", label: $_t("Are left out") },
    ]}
    inRow
    onchange={(others) => studio.set(step.id, { others })}
  />
{/if}
