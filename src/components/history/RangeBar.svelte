<script lang="ts">
  import { RANGES, titleOf, type History, type Range } from "$lib/history";
  import { _t } from "$lib/i18n";
  import { locale } from "svelte-i18n";
  /** A day, a week, a month or a year, and the arrows to go back and on. */
  let {
    range = $bindable("day"),
    on = $bindable(),
    around,
    busy = false,
    controls,
  }: {
    range?: Range;
    /** The first day, or nothing for the latest. */
    on?: string;
    /** What is before and after the graph that is there. */
    around?: Pick<History, "before" | "after">;
    busy?: boolean;
    /** The id of what it changes. */
    controls: string;
  } = $props();

  const names = $derived<Record<Range, { short: string; latest: string }>>({
    day: { short: $_t("Day"), latest: $_t("Last 24 hours") },
    week: { short: $_t("Week"), latest: $_t("Last 7 days") },
    month: { short: $_t("Month"), latest: $_t("Last 30 days") },
    year: { short: $_t("Year"), latest: $_t("Last 12 months") },
  });
  const title = $derived(
    titleOf({ range, on: on ?? null }, Date.now(), $locale ?? undefined) ||
      names[range].latest,
  );
  const go = (where: string | null | undefined) =>
    (on = where && where !== "now" ? where : undefined);
  const arrow =
    "inline-flex size-11 flex-none items-center justify-center rounded-lg border border-hairline bg-raised text-ink hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-45";
</script>

{#snippet step(back: boolean)}
  <svg viewBox="0 0 16 16" class="size-4" aria-hidden="true">
    <path
      d={back ? "M10 3 5 8l5 5" : "m6 3 5 5-5 5"}
      class="fill-none stroke-current"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
{/snippet}

<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
  <div
    role="group"
    aria-label={$_t("How far to look back")}
    class="flex overflow-hidden rounded-lg border border-hairline bg-raised max-[480px]:w-full"
  >
    {#each RANGES as one (one)}
      <button
        type="button"
        aria-pressed={range === one}
        aria-controls={controls}
        onclick={() => {
          range = one;
          on = undefined;
        }}
        class="min-h-11 flex-auto border-l border-hairline px-3 text-[13px]/5 font-medium whitespace-nowrap first:border-l-0 hover:bg-tint focus-visible:-outline-offset-2 aria-pressed:bg-ink aria-pressed:text-ground"
        >{names[one].short}</button
      >
    {/each}
  </div>
  <div class="flex items-center gap-2 max-[480px]:w-full max-[480px]:justify-between">
    <button
      type="button"
      class={arrow}
      aria-label={$_t("Earlier")}
      disabled={busy || !around?.before}
      onclick={() => go(around?.before)}>{@render step(true)}</button
    >
    <p class="min-w-[9.5rem] text-center text-sm font-medium" aria-live="polite">{title}</p>
    <button
      type="button"
      class={arrow}
      aria-label={$_t("Later")}
      disabled={busy || !around?.after}
      onclick={() => go(around?.after)}>{@render step(false)}</button
    >
  </div>
</div>
