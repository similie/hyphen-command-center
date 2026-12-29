<script lang="ts">
  import { _t } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  /** How far back the numbers go. */
  const studio = useStudio();
  const periods = $derived([
    { hours: 1, label: $_t("Hour") },
    { hours: 24, label: $_t("Day") },
    { hours: 168, label: $_t("Week") },
  ]);
</script>

<div
  class="grid grid-cols-3 divide-x divide-hairline overflow-hidden rounded-lg border border-hairline"
  role="group"
  aria-label={$_t("How far back")}
>
  {#each periods as { hours, label } (hours)}
    {@const here = studio.live.hours === hours}
    <button
      type="button"
      class="min-h-10 text-[13px] font-medium {here ? 'bg-tint text-ink' : 'text-muted hover:text-ink'}"
      aria-pressed={here}
      onclick={() => studio.live.over(hours)}>{label}</button
    >
  {/each}
</div>
