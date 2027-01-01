<script module lang="ts">
  import type { History, Range } from "$lib/history";
  /** Without the names of the device and the reading, because a public page doesn't get them. */
  export type Looked = Omit<History, "device" | "reading">;
  export type Ask = (query: {
    reading: string;
    range: Range;
    on?: string;
  }) => Promise<Looked>;
</script>

<script lang="ts">
  import Button from "$components/ui/Button.svelte";
  import DataTable from "$components/ui/DataTable.svelte";
  import { wordsFor, type Reading } from "$lib/highlights";
  import { timeOf, withNew } from "$lib/history";
  import { _t } from "$lib/i18n";
  import type { Units } from "$lib/preferences";
  import { offsetIn } from "$lib/time-zones";
  import { untrack } from "svelte";
  import { locale } from "svelte-i18n";
  import Chart from "./Chart.svelte";
  /** One reading over a time that somebody chose: as a graph or a table, and in a few words. */
  let {
    reading,
    ask,
    range,
    on,
    units = null,
    timesIn,
    newest,
    busy = $bindable(true),
    onlook,
  }: {
    reading: Pick<Reading, "id" | "label" | "show" | "unit" | "decimals">;
    ask: Ask;
    range: Range;
    /** The first day, or nothing for the latest. */
    on?: string;
    units?: Units | null;
    /** The zone somebody wants to read the last 24 hours in. Days are always those of the place. */
    timesIn?: string;
    /** What came in since the page opened. */
    newest?: { at: number; value: number | null };
    busy?: boolean;
    /** Says what is before and after it. */
    onlook?: (history: Looked) => void;
  } = $props();

  const language = $derived($locale ?? undefined);

  let history = $state.raw<Looked & { reading: string }>();
  let failed = $state(false);
  let asTable = $state(false);
  let asked = 0;
  let loadedAt = 0;

  const load = async (quietly = false) => {
    const turn = ++asked;
    if (!quietly) busy = true;
    const of = reading.id;
    try {
      const found = await ask({ reading: of, range, on });
      if (turn !== asked) return;
      history = { ...found, reading: of };
      loadedAt = Date.now();
      failed = false;
      onlook?.(found);
    } catch (error) {
      if (turn !== asked || quietly) return;
      console.error("Error looking back:", error);
      failed = true;
    }
    busy = false;
  };
  // Every message makes a new reading, and only another one is a reason to ask again.
  const which = $derived(reading.id);
  $effect(() => {
    void [which, range, on];
    untrack(() => load());
  });

  const AGAIN = 5 * 60_000;
  $effect(() => {
    if (!newest) return;
    const { at, value } = newest;
    untrack(() => {
      if (!history || history.reading !== which || on || busy) return;
      history = { ...history, ...withNew(history, at, value) };
      if (history.step !== "reading" && Date.now() - loadedAt > AGAIN) load(true);
    });
  });

  const words = $derived(wordsFor(reading, units, language));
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
</script>

<div aria-busy={busy}>
  {#if failed}
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-muted">
      {$_t("The graph did not load.")}
      <Button onclick={() => load()}>{$_t("Try again")}</Button>
    </div>
  {:else if history?.reading !== which}
    <span role="status" class="block h-[240px] animate-pulse rounded-md bg-hairline/50"
      ><span class="sr-only">{$_t("Loading")}</span></span
    >
  {:else}
    <div class="transition-opacity {busy ? 'opacity-45' : ''}">
      {#if empty}
        <p class="grid h-[240px] place-items-center rounded-md border border-hairline text-muted">
          {history.filling
            ? $_t("Hyphen is still going through the older readings. Look again in a few minutes.")
            : $_t("Nothing was measured in this time.")}
        </p>
      {:else if asTable}
        <div class="max-h-[420px] overflow-y-auto rounded-md border border-hairline">
          <DataTable
            caption={reading.label}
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
