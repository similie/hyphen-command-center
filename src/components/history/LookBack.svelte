<script lang="ts">
  import { DataTable, Button } from "$components/ui";
  import { wordsFor, type Reading } from "$lib/highlights";
  import { RANGES, timeOf, titleOf, withNew, type History, type Range } from "$lib/history";
  import { _t } from "$lib/i18n";
  import type { Units } from "$lib/preferences";
  import { offsetIn } from "$lib/time-zones";
  import { untrack } from "svelte";
  import { locale } from "svelte-i18n";
  import Chart from "./Chart.svelte";
  /** One reading over a day, a week, a month or a year, and everything before. */
  let {
    reading,
    ask,
    units = null,
    timesIn,
    newest,
  }: {
    reading: Reading;
    ask: (query: { reading: string; range: Range; on?: string }) => Promise<History>;
    units?: Units | null;
    /** The zone somebody wants to read the last 24 hours in. Days are always those of the place. */
    timesIn?: string;
    /** What came in since the page opened. */
    newest?: { at: number; value: number | null };
  } = $props();

  const id = $props.id();
  const names = $derived<Record<Range, { short: string; latest: string }>>({
    day: { short: $_t("Day"), latest: $_t("Last 24 hours") },
    week: { short: $_t("Week"), latest: $_t("Last 7 days") },
    month: { short: $_t("Month"), latest: $_t("Last 30 days") },
    year: { short: $_t("Year"), latest: $_t("Last 12 months") },
  });
  const language = $derived($locale ?? undefined);

  let range = $state<Range>("day");
  /** The first day, or nothing for the latest. */
  let on = $state<string>();
  let history = $state.raw<History>();
  let phase = $state<"busy" | "ready" | "failed">("busy");
  let asTable = $state(false);
  let asked = 0;
  let loadedAt = 0;

  const load = async (quietly = false) => {
    const turn = ++asked;
    if (!quietly) phase = "busy";
    try {
      const found = await ask({ reading: reading.id, range, on });
      if (turn !== asked) return;
      history = found;
      loadedAt = Date.now();
      phase = "ready";
    } catch (error) {
      if (turn !== asked || quietly) return;
      console.error("Error looking back:", error);
      phase = "failed";
    }
  };
  // Another reading keeps the days that somebody is looking at.
  $effect(() => {
    void [reading.id, range, on];
    untrack(() => load());
  });

  const AGAIN = 5 * 60_000;
  $effect(() => {
    if (!newest) return;
    const { at, value } = newest;
    untrack(() => {
      if (!history || history.reading !== reading.id || on) return;
      history = withNew(history, at, value);
      if (history.step !== "reading" && Date.now() - loadedAt > AGAIN) load(true);
    });
  });

  const go = (where: string | null | undefined) =>
    (on = where && where !== "now" ? where : undefined);
  const words = $derived(wordsFor(reading, units, language));
  const title = $derived(
    titleOf({ range, on: on ?? null }, Date.now(), language) || names[range].latest,
  );
  /** The days on it are those of the place, so its hours are too. */
  const zone = $derived(
    (history?.range === "day" && !history.on && timesIn) || history?.zone || "UTC",
  );
  const summary = $derived.by(() => {
    const whole = history?.whole;
    if (!whole) return "";
    if (history!.overTime === "total")
      return $_t("{total} in all", { values: { total: words.words(whole.value) } });
    return $_t("{average} on average, between {low} and {high}", {
      values: {
        average: words.words(whole.value),
        low: words.words(whole.low ?? whole.value),
        high: words.words(whole.high ?? whole.value),
      },
    });
  });
  const empty = $derived(!history?.value.some((value) => value !== null));
  const rows = $derived(
    asTable && history
      ? history.at.flatMap((_, i) => (history!.value[i] === null ? [] : [i])).reverse()
      : [],
  );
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
        aria-controls={id}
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
      disabled={phase === "busy" || !history?.before}
      onclick={() => go(history?.before)}>{@render step(true)}</button
    >
    <p class="min-w-[9.5rem] text-center text-sm font-medium" aria-live="polite">{title}</p>
    <button
      type="button"
      class={arrow}
      aria-label={$_t("Later")}
      disabled={phase === "busy" || !history?.after}
      onclick={() => go(history?.after)}>{@render step(false)}</button
    >
  </div>
</div>

<div {id} class="mt-4" aria-busy={phase === "busy"}>
  {#if phase === "failed"}
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-muted">
      {$_t("The graph did not load.")}
      <Button onclick={() => load()}>{$_t("Try again")}</Button>
    </div>
  {:else if !history}
    <span role="status" class="block h-[240px] animate-pulse rounded-md bg-hairline/50"
      ><span class="sr-only">{$_t("Loading")}</span></span
    >
  {:else}
    <div class="transition-opacity {phase === 'busy' ? 'opacity-45' : ''}">
      {#if empty}
        <p class="grid h-[240px] place-items-center rounded-md border border-hairline text-muted">
          {history.filling
            ? $_t("Hyphen is still going through the older readings. Look again in a few minutes.")
            : $_t("Nothing was measured in this time.")}
        </p>
      {:else if asTable}
        <div class="max-h-[420px] overflow-y-auto rounded-md border border-hairline">
          <DataTable
            caption="{reading.label}. {title}"
            columns={[
              $_t("Time"),
              history.step === "reading"
                ? $_t("Value")
                : history.overTime === "total"
                  ? $_t("Total")
                  : $_t("Average"),
              ...(history.low ? [$_t("Lowest"), $_t("Highest")] : []),
            ]}
          >
            {#each rows as i (i)}
              <tr>
                <td data-label={$_t("Time")}>{timeOf(history, i, zone, language)}</td>
                <td data-label={history.overTime === "total" ? $_t("Total") : $_t("Average")}
                  >{words.words(history.value[i]!)}</td
                >
                {#if history.low && history.high}
                  <td data-label={$_t("Lowest")}>{words.words(history.low[i]!)}</td>
                  <td data-label={$_t("Highest")}>{words.words(history.high[i]!)}</td>
                {/if}
              </tr>
            {/each}
          </DataTable>
        </div>
      {:else}
        <Chart {history} {reading} {zone} {words} {summary} />
      {/if}
      <div class="mt-2 flex flex-wrap items-center justify-between gap-x-4 text-[13px]/5 text-muted">
        <p>
          {summary}
          {#if timesIn && timesIn !== history.zone}
            <span class="block">
              {zone === history.zone
                ? $_t("Times are those of the device, {zone}.", {
                    values: { zone: offsetIn(zone, history.to) },
                  })
                : $_t("Times are {zone}, not those of the device.", {
                    values: { zone: offsetIn(zone, history.to) },
                  })}
            </span>
          {/if}
          {#if history.filling && !empty}
            <span class="block"
              >{$_t("Hyphen is still going through the older readings, so there can be more in a few minutes.")}</span
            >
          {/if}
        </p>
        {#if !empty}
          <Button kind="text" onclick={() => (asTable = !asTable)}
            >{asTable ? $_t("Show as a graph") : $_t("Show as a table")}</Button
          >
        {/if}
      </div>
    </div>
  {/if}
</div>
