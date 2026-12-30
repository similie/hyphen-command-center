<script lang="ts">
  import { _t, type FlowStep } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  import ValueField from "../ValueField.svelte";
  let { step }: { step: FlowStep } = $props();
  const studio = useStudio();
</script>

<ValueField
  step={step.id}
  label={$_t("What to write down")}
  hint={$_t("Optional. Without it, the whole message and what was found on the way.")}
  value={step.settings.value ?? ""}
  onchange={(value) => studio.set(step.id, { value: value || undefined })}
/>
<p class="text-[13px]/5 text-muted">
  {$_t("You see it with Try, and under Live once the flow is published. The last 50 are kept, for a day. The message itself goes on as it is.")}
</p>
