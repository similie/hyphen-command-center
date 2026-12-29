<script lang="ts">
  import { Field } from "$components/ui";
  import { _t, type FlowStep } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  import ValueField from "../ValueField.svelte";
  let { step }: { step: FlowStep } = $props();
  const studio = useStudio();
</script>

<ValueField
  step={step.id}
  label={$_t("Value to keep")}
  value={step.settings.value}
  onchange={(value) => studio.set(step.id, { value })}
/>
<Field
  label={$_t("Name for the last value")}
  hint={$_t(
    "The next steps find the value of the message before this one under this name, and when that was.",
  )}
>
  {#snippet children(attributes)}
    <input
      {...attributes}
      class="control font-mono text-[13px]!"
      autocapitalize="off"
      spellcheck="false"
      readonly={!studio.editable}
      value={step.settings.as ?? ""}
      oninput={(event) => studio.set(step.id, { as: event.currentTarget.value.trim() })}
    />
  {/snippet}
</Field>
<ValueField
  step={step.id}
  label={$_t("Keep one for each")}
  hint={$_t("Optional. There is always one for each device. Choose a value here when a device sends for several things, such as channels.")}
  value={step.settings.group ?? ""}
  onchange={(group) => studio.set(step.id, { group: group || undefined })}
/>
