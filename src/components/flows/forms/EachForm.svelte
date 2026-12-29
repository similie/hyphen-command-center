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
  label={$_t("List")}
  hint={$_t(
    "Fields work too: each one becomes a message with its key and its value.",
  )}
  value={step.settings.list}
  onchange={(list) => studio.set(step.id, { list })}
/>
<Field
  label={$_t("Keep the whole message as")}
  hint={$_t("Optional. The next steps can then use it under this name.")}
>
  {#snippet children(attributes)}
    <input
      {...attributes}
      class="control font-mono text-[13px]!"
      autocapitalize="off"
      spellcheck="false"
      readonly={!studio.editable}
      value={step.settings.keep ?? ""}
      oninput={(event) =>
        studio.set(step.id, { keep: event.currentTarget.value.trim() || undefined })}
    />
  {/snippet}
</Field>
