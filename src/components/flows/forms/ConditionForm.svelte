<script lang="ts">
  import type { FlowStep } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  import Tests from "./Tests.svelte";
  let { step }: { step: FlowStep } = $props();
  const studio = useStudio();
</script>

<Tests
  step={step.id}
  asked={step.settings}
  onchange={(next, what) => studio.set(step.id, next, what)}
/>
