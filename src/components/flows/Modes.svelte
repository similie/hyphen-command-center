<script lang="ts">
  import { _t } from "$lib";
  import { useStudio, type Mode } from "$lib/flows/studio.svelte";
  /** Drawing, trying the draft on a real message, or watching what runs. */
  const studio = useStudio();
  const modes = $derived<{ mode: Mode; label: string; title: string; off?: boolean }[]>([
    { mode: "draw", label: $_t("Draw"), title: $_t("Change the flow") },
    { mode: "try", label: $_t("Try"), title: $_t("See what happens with a real message. Nothing is sent.") },
    {
      mode: "live",
      label: $_t("Live"),
      title: studio.version
        ? $_t("See what goes through it now")
        : $_t("There is something to see after you publish it"),
      off: !studio.version,
    },
  ]);
</script>

<div
  class="flex overflow-hidden rounded-lg border border-hairline divide-x divide-hairline"
  role="group"
  aria-label={$_t("What to do here")}
>
  {#each modes as { mode, label, title, off } (mode)}
    {@const here = studio.mode === mode && !studio.looking}
    <button
      type="button"
      class="min-h-11 px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-45 {here
        ? 'bg-tint text-ink'
        : 'bg-raised text-muted enabled:hover:text-ink'}"
      aria-pressed={here}
      {title}
      disabled={off}
      onclick={() => studio.turnTo(mode)}>{label}</button
    >
  {/each}
</div>
