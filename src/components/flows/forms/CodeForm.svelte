<script lang="ts">
  import { Field } from "$components/ui";
  import { _t, type FlowStep } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  /** JavaScript for what no other step can do. */
  let { step }: { step: FlowStep } = $props();
  const studio = useStudio();
  const code = $derived((step.settings.code ?? "") as string);
</script>

<Field
  label={$_t("Code, in JavaScript")}
  hint={$_t(
    "It knows message, device, received and found. Return the message, or null to stop here. It has no network, no files and half a second. What it writes with console.log is in the log of the flow.",
  )}
>
  {#snippet children(attributes)}
    <textarea
      {...attributes}
      class="control overflow-x-auto font-mono text-[13px]! whitespace-pre"
      rows={Math.min(24, Math.max(12, code.split("\n").length + 1))}
      autocapitalize="off"
      spellcheck="false"
      readonly={!studio.editable}
      value={code}
      oninput={(event) => studio.set(step.id, { code: event.currentTarget.value })}
    ></textarea>
  {/snippet}
</Field>
