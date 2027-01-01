<script module lang="ts">
  import type { Points, Range } from "$lib/history";
  import type { Reading } from "$lib/highlights";
  /** Without the names of the device and the reading, because a public page doesn't get them. */
  export type Looked = Points;
  export type Ask = (query: {
    reading: string;
    range: Range;
    on?: string;
  }) => Promise<Looked>;
  /** One reading to look back at. */
  export type Line = {
    /** Its colour goes with this. */
    key: string;
    reading: Pick<Reading, "id" | "label" | "show" | "unit" | "decimals">;
    /** What to call it among the others. */
    label?: string;
    href?: string;
    ask: Ask;
    /** What came in since the page opened. */
    newest?: { at: number; value: number | null };
  };
</script>

<script lang="ts">
  import Button from "$components/ui/Button.svelte";
  import DataTable from "$components/ui/DataTable.svelte";
  import { wordsFor } from "$lib/highlights";
  import { coloursFor, graphsOf, rowsOf, spanOf, timeOf, withNew } from "$lib/history";
  import { _t } from "$lib/i18n";
  import type { Units } from "$lib/preferences";
  import { offsetIn } from "$lib/time-zones";
  import { untrack } from "svelte";
  import { locale } from "svelte-i18n";
  import Chart, { type Drawn } from "./Chart.svelte";
  import Swatch from "./Swatch.svelte";
  /** One or several readings over a time that somebody chose: as graphs or a table, and in a few words. */
  let {
    lines,
    range,
    on,
    units = null,
    timesIn,
    busy = $bindable(true),
    onlook,
    onhide,
    follow = false,
  }: {
    lines: Line[];
    range: Range;
    /** The first day, or nothing for the latest. */
    on?: string;
    units?: Units | null;
    /** The zone somebody wants to read the last 24 hours in. Days are always those of the place. */
    timesIn?: string;
    busy?: boolean;
    /** Says what is before and after it. */
    onlook?: (around: Pick<Looked, "before" | "after">) => void;
    /** Takes one of them out. Then each has its name below the graph, also when it is the only one. */
    onhide?: (key: string) => void;
    /** Nothing tells this page what comes in, so it asks by itself. */
    follow?: boolean;
  } = $props();

  const AGAIN = 5 * 60_000;
  const language = $derived($locale ?? undefined);
  const named = $derived(lines.length > 1 || !!onhide);

  type Found = { history?: Looked; loadedAt: number };
  /** By line and time. Without a history it didn't load. */
  let found = $state.raw(new Map<string, Found>());
  let asTable = $state(false);
  const turns = new Map<string, number>();
  const nameOf = ({ key, reading }: Line) => JSON.stringify([key, reading.id, range, on]);
  const names = $derived(lines.map(nameOf));
  const settled = $derived(names.every((name) => found.has(name)));

  const load = async (line: Line, quietly = false) => {
    const name = nameOf(line);
    const turn = (turns.get(name) ?? 0) + 1;
    turns.set(name, turn);
    const isLast = () => turns.get(name) === turn && names.includes(name);
    const keep = (one: Found) => {
      // What nobody looks at any more is asked again the next time.
      const others = [...found].filter(([other]) => names.includes(other) && other !== name);
      found = new Map([...others, [name, one]]);
    };
    try {
      const history = await line.ask({ reading: line.reading.id, range, on });
      if (isLast()) keep({ history, loadedAt: Date.now() });
    } catch (error) {
      if (!isLast() || quietly) return;
      console.error("Error looking back:", error);
      keep({ loadedAt: Date.now() });
    }
  };
  const again = (line: Line) => {
    found = new Map([...found].filter(([name]) => name !== nameOf(line)));
    load(line);
  };
  // Every message makes new readings, and only another one is a reason to ask again.
  const wanted = $derived(names.join());
  $effect(() => {
    void wanted;
    untrack(() => {
      for (const line of lines) if (!found.get(nameOf(line))?.history) load(line);
    });
  });
  $effect(() => {
    busy = !settled;
  });

  const stamps = $derived(lines.map(({ newest }) => newest?.at).join());
  $effect(() => {
    void stamps;
    untrack(() => {
      if (on) return;
      const next = new Map(found);
      for (const line of lines) {
        const one = found.get(nameOf(line));
        if (!line.newest || !one?.history) continue;
        const history = withNew(one.history, line.newest.at, line.newest.value);
        if (history !== one.history) next.set(nameOf(line), { ...one, history });
        else if (history.step !== "reading" && Date.now() - one.loadedAt > AGAIN) load(line, true);
      }
      found = next;
    });
  });
  $effect(() => {
    if (!follow) return;
    const timer = setInterval(() => {
      if (!on && !document.hidden) for (const line of lines) load(line, true);
    }, AGAIN);
    return () => clearInterval(timer);
  });

  let colours = new Map<string, number>();
  const ready = $derived.by(() => {
    colours = coloursFor(colours, lines.map(({ key }) => key));
    return lines.flatMap((line): (Drawn & { line: Line })[] => {
      const history = found.get(nameOf(line))?.history;
      if (!history) return [];
      const { key, reading, label = reading.label } = line;
      const words = wordsFor(reading, units, language);
      return [{ line, key, label, reading, history, words, ...(named && { colour: colours.get(key) }) }];
    });
  });
  /** While the next ones load, what was there stays, but only when it is about the same. */
  let before = $state.raw<typeof ready>([]);
  $effect(() => {
    if (settled) before = ready;
  });
  const drawn = $derived(
    settled
      ? ready
      : before.every((one) => lines.some(({ key, reading }) => key === one.key && reading.id === one.reading.id))
        ? before
        : [],
  );
  const failed = $derived(lines.filter((line) => settled && !found.get(nameOf(line))?.history));
  $effect(() => {
    if (!settled || !ready.length) return;
    onlook?.({
      before: ready.find(({ history }) => history.before)?.history.before ?? null,
      after: ready[0].history.after,
    });
  });

  const first = $derived(drawn[0]?.history);
  /** The days on it are those of the place, so its hours are too. */
  const zone = $derived((first?.range === "day" && !first.on && timesIn) || first?.zone || "UTC");
  const inWords = ({ history, words }: Drawn) => {
    const { whole, overTime } = history;
    if (!whole) return "";
    if (overTime === "total")
      return $_t("{total} in all", { values: { total: words.words(whole.value) } });
    return $_t("{average} on average, between {low} and {high}", {
      values: {
        average: words.words(whole.value),
        low: words.words(whole.low ?? whole.value),
        high: words.words(whole.high ?? whole.value),
      },
    });
  };
  const summaryOf = (some: Drawn[]) =>
    some.length === 1
      ? inWords(some[0])
      : some.map((one) => `${one.label}: ${inWords(one) || $_t("Nothing was measured in this time.")}`).join(" ");
  const hasValues = ({ history }: Drawn) => history.value.some((value) => value !== null);
  const filling = $derived(drawn.some(({ history }) => history.filling));
  const full = $derived(drawn.filter(hasValues));
  const graphs = $derived(graphsOf(full));
  const span = $derived(full.length ? spanOf(full.map(({ history }) => history)) : undefined);

  let moment = $state<number>();
  let above = $state<string>();
  let rooms = $state<number[]>([]);
  let barred = $state<boolean[]>([]);
  const least = $derived(graphs.length > 1 ? Math.max(0, ...rooms.slice(0, graphs.length)) : 0);
  // Another time has other moments.
  $effect(() => {
    void [wanted, graphs.length];
    untrack(() => (moment = above = undefined));
  });

  const table = $derived(asTable ? rowsOf(full.map(({ history }) => history)) : undefined);
  const valueName = ({ history }: Drawn) =>
    history.step === "reading"
      ? $_t("Value")
      : history.overTime === "total"
        ? $_t("Total")
        : $_t("Average");
</script>

{#snippet legend(some: Drawn[], bar = false)}
  <ul class="grid gap-x-6 min-[640px]:grid-cols-[repeat(auto-fit,minmax(300px,1fr))]">
    {#each some as one (one.key)}
      {@const { href } = lines.find(({ key }) => key === one.key) ?? {}}
      <li
        class="flex min-h-11 items-center gap-2.5 text-[13px]/5"
        onpointerenter={() => (above = one.key)}
        onpointerleave={() => (above = undefined)}
      >
        <Swatch colour={one.colour} {bar} />
        <div class="min-w-0 flex-1 py-1">
          <p class="truncate font-medium">
            {#if href}<a {href} class="link">{one.label}</a>{:else}{one.label}{/if}
          </p>
          <p class="text-muted">
            {inWords(one) || $_t("Nothing was measured in this time.")}
          </p>
        </div>
        {#if onhide && lines.length > 1}
          <Button kind="text" onclick={() => onhide(one.key)}
            >{$_t("Hide")}<span class="sr-only">&nbsp;{one.label}</span></Button
          >
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

<div aria-busy={busy}>
  {#if settled && failed.length === lines.length}
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-muted">
      {$_t("The graph did not load.")}
      <Button onclick={() => failed.forEach(again)}>{$_t("Try again")}</Button>
    </div>
  {:else if !drawn.length}
    <span role="status" class="block h-[240px] animate-pulse rounded-md bg-hairline/50"
      ><span class="sr-only">{$_t("Loading")}</span></span
    >
  {:else}
    <div class="transition-opacity {busy ? 'opacity-45' : ''}">
      {#if !full.length}
        <p class="grid h-[240px] place-items-center rounded-md border border-hairline text-muted">
          {filling
            ? $_t("Hyphen is still going through the older readings. Look again in a few minutes.")
            : $_t("Nothing was measured in this time.")}
        </p>
      {:else if table}
        <div class="max-h-[420px] overflow-auto rounded-md border border-hairline">
          {#if full.length === 1}
            {@const [one] = full}
            {@const { history, words } = one}
            <DataTable
              caption={one.label}
              columns={[
                $_t("Time"),
                valueName(one),
                ...(history.low ? [$_t("Lowest"), $_t("Highest")] : []),
              ]}
            >
              {#each table.rows as [{ i }] (i)}
                <tr>
                  <td data-label={$_t("Time")}>{timeOf(history, i, zone, language)}</td>
                  <td data-label={valueName(one)}>{words.words(history.value[i]!)}</td>
                  {#if history.low && history.high}
                    <td data-label={$_t("Lowest")}>{words.words(history.low[i]!)}</td>
                    <td data-label={$_t("Highest")}>{words.words(history.high[i]!)}</td>
                  {/if}
                </tr>
              {/each}
            </DataTable>
          {:else if table.together}
            <DataTable
              caption={full.map(({ label }) => label).join(", ")}
              columns={[$_t("Time"), ...full.map(({ label }) => label)]}
            >
              {#each table.rows as row (row[0].i)}
                <tr>
                  <td data-label={$_t("Time")}
                    >{timeOf(full[0].history, row[0].i, zone, language)}</td
                  >
                  {#each full as { key, label, history, words }, line (key)}
                    {@const value = history.value[row[0].i]}
                    <td data-label={label}>{value === null ? "" : words.words(value)}</td>
                  {/each}
                </tr>
              {/each}
            </DataTable>
          {:else}
            <DataTable
              caption={full.map(({ label }) => label).join(", ")}
              columns={[$_t("Time"), $_t("Name"), $_t("Value")]}
            >
              {#each table.rows as [{ line, i }] (`${line} ${i}`)}
                {@const { label, history, words } = full[line]}
                <tr>
                  <td data-label={$_t("Time")}>{timeOf(history, i, zone, language)}</td>
                  <td data-label={$_t("Name")}>{label}</td>
                  <td data-label={$_t("Value")}>{words.words(history.value[i]!)}</td>
                </tr>
              {/each}
            </DataTable>
          {/if}
        </div>
      {:else}
        <div class="grid gap-4">
          {#each graphs as some, n (some.map(({ key }) => key).join())}
            <div>
              {#if graphs.length > 1}{@render legend(some, barred[n])}{/if}
              <Chart
                lines={some}
                {zone}
                {span}
                {least}
                {above}
                summary={summaryOf(some)}
                times={n === graphs.length - 1}
                bind:moment
                bind:room={() => rooms[n] ?? 0, (room) => (rooms[n] = room)}
                bind:barred={() => barred[n] ?? false, (is) => (barred[n] = is)}
              />
            </div>
          {/each}
        </div>
      {/if}
      {#if named && (graphs.length < 2 || table)}
        <div class="mt-3">{@render legend(drawn, !table && barred[0])}</div>
      {:else if named && full.length < drawn.length}
        {@render legend(drawn.filter((one) => !hasValues(one)))}
      {/if}
      {#each failed as line (line.key)}
        <p class="flex flex-wrap items-center gap-x-4 text-[13px]/5 text-muted">
          {$_t("{name} did not load.", { values: { name: line.label ?? line.reading.label } })}
          <Button kind="text" onclick={() => again(line)}>{$_t("Try again")}</Button>
        </p>
      {/each}
      <div class="mt-2 flex flex-wrap items-center justify-between gap-x-4 text-[13px]/5 text-muted">
        <p>
          {#if !named}{summaryOf(drawn)}{/if}
          {#if timesIn && first && timesIn !== first.zone}
            <span class="block">
              {zone === first.zone
                ? $_t("Times are those of the place, {zone}.", {
                    values: { zone: offsetIn(zone, first.to) },
                  })
                : $_t("Times are {zone}, not those of the place.", {
                    values: { zone: offsetIn(zone, first.to) },
                  })}
            </span>
          {/if}
          {#if filling && full.length}
            <span class="block"
              >{$_t("Hyphen is still going through the older readings, so there can be more in a few minutes.")}</span
            >
          {/if}
        </p>
        {#if full.length}
          <Button kind="text" onclick={() => (asTable = !asTable)}
            >{asTable ? $_t("Show as a graph") : $_t("Show as a table")}</Button
          >
        {/if}
      </div>
    </div>
  {/if}
</div>
