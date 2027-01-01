<script lang="ts">
  import type { Reading, wordsFor } from "$lib/highlights";
  import { drawingOf, loneOnes, ticksOf, timeOf } from "$lib/history";
  import { _t } from "$lib/i18n";
  import { isNight } from "$lib/theme";
  import { onMount } from "svelte";
  import { locale } from "svelte-i18n";
  import type uPlot from "uplot";
  import type { Looked } from "./Look.svelte";
  import "uplot/dist/uPlot.min.css";
  /** One reading over time: a line with the range around it, or bars. */
  let {
    history,
    reading,
    zone,
    words,
    summary,
  }: {
    history: Looked;
    reading: Pick<Reading, "label" | "show">;
    /** The one to show times in. */
    zone: string;
    /** In the unit somebody wants to see. */
    words: ReturnType<typeof wordsFor>;
    /** What a screen reader says instead. */
    summary: string;
  } = $props();

  const HEIGHT = 240;
  let box = $state<HTMLElement>();
  let Plot = $state.raw<typeof uPlot>();
  let width = $state(0);
  /** How much room the numbers take on the left. */
  let gutter = $state(0);
  /** The point under the pointer. */
  let near = $state<{ i: number; left: number; top: number }>();

  onMount(() => {
    // Only pages with a graph need it, and only in a browser.
    import("uplot").then(({ default: loaded }) => (Plot = loaded));
  });

  const bars = $derived(reading.show === "bar" && history.step !== "reading");
  const drawing = $derived(drawingOf(history, words.of));
  const language = $derived($locale ?? undefined);
  const ticks = $derived(ticksOf(history, zone, Math.floor(width / 75), language));
  const data = $derived(
    [
      drawing.x,
      drawing.low ?? drawing.x.map(() => null),
      drawing.high ?? drawing.x.map(() => null),
      drawing.value,
    ] as uPlot.AlignedData,
  );

  const colour = (name: string) =>
    getComputedStyle(box!).getPropertyValue(`--color-${name}`).trim();
  /** From zero for bars. A line gets a little room, but not below a zero it never goes under. */
  const span = (low: number | null, high: number | null): [number, number] => {
    if (low === null || high === null) return [0, 1];
    if (bars) return [Math.min(0, low), high > 0 ? high * 1.05 : low < 0 ? 0 : 1];
    const room = (high - low) * 0.08 || Math.abs(high) * 0.05 || 1;
    return [low >= 0 ? Math.max(0, low - room) : low - room, high + room];
  };

  const options = (on: string, muted: string, line: string, surface: string): uPlot.Options => {
    const font = `13px ${getComputedStyle(box!).fontFamily}`;
    const axis = { stroke: muted, font, ticks: { show: false }, grid: { stroke: line, width: 1 } };
    return {
      width,
      height: HEIGHT,
      ms: 1,
      legend: { show: false },
      padding: [10, 8, 0, 0],
      cursor: {
        y: false,
        drag: { x: false, y: false, setScale: false },
        // The line stands on a point, and not between two.
        move: (u, left, top) => {
          if (left < 0 || !u.data[0].length) return [left, top];
          return [u.valToPos(u.data[0][u.posToIdx(left)], "x"), top];
        },
        // Only on the line itself, and not on the lowest and the highest.
        points: {
          size: (_, i) => (i === 3 && !bars ? 10 : 0),
          width: (_, i) => (i === 3 && !bars ? 2 : 0),
          stroke: surface,
          fill: on,
        },
      },
      scales: {
        x: { range: () => [history.from, history.to] },
        y: { range: (_, low, high) => span(low, high) },
      },
      axes: [
        {
          ...axis,
          size: 34,
          gap: 10,
          grid: { show: false },
          splits: () => ticks.map(({ at }) => at),
          values: () => ticks.map(({ label }) => label),
        },
        {
          ...axis,
          space: 44,
          gap: 8,
          values: (_, splits) => splits.map((value) => value.toLocaleString(language, { maximumFractionDigits: 6 })),
          size: (_, values) => 14 + 7.5 * Math.max(2, ...(values ?? []).map((value) => String(value).length)),
        },
      ],
      series: [
        {},
        { stroke: "transparent", points: { show: false } },
        { stroke: "transparent", points: { show: false } },
        bars
          ? {
              fill: on,
              width: 0,
              points: { show: false },
              paths: Plot!.paths.bars!({ size: [0.7, 24], radius: [0.2, 0] }),
            }
          : {
              stroke: on,
              width: 2,
              points: {
                show: false,
                size: 6,
                fill: on,
                // A line can't show a reading with nothing beside it.
                filter: (u) => loneOnes(u.data[3] as (number | null)[]),
              },
            },
      ],
      bands: drawing.low ? [{ series: [2, 1], fill: `color-mix(in srgb, ${on} 16%, transparent)` }] : [],
      hooks: {
        setCursor: [
          (u) => {
            const i = u.cursor.idx ?? -1;
            const value = u.data[3][i];
            near =
              value === null || value === undefined
                ? undefined
                : { i, left: u.valToPos(u.data[0][i], "x"), top: u.valToPos(value, "y") };
          },
        ],
      },
    };
  };

  // Another theme, another width and another kind of graph each need a new one.
  $effect(() => {
    void $isNight;
    if (!Plot || !box || !width) return;
    near = undefined;
    const made = new Plot(
      options(colour("on"), colour("muted"), colour("hairline"), colour("raised")),
      data,
      box,
    );
    gutter = made.over.offsetLeft;
    // A finger moves the line too, and up and down still moves the page.
    const follow = ({ clientX, clientY }: PointerEvent) => {
      const { left, top } = made.over.getBoundingClientRect();
      made.setCursor({ left: clientX - left, top: clientY - top });
    };
    made.over.style.touchAction = "pan-y";
    made.over.addEventListener("pointermove", follow);
    return () => made.destroy();
  });

  const shown = $derived.by(() => {
    if (!near) return undefined;
    const i = drawing.point[near.i];
    const value = history.value[i];
    if (value === undefined || value === null) return undefined;
    const [low, high] = [history.low?.[i], history.high?.[i]];
    return {
      time: timeOf(history, i, zone, language),
      value: words.words(value),
      range:
        low !== undefined && low !== null && high !== undefined && high !== null && low !== high
          ? $_t("{low} to {high}", { values: { low: words.words(low), high: words.words(high) } })
          : "",
      end: near.left > width / 2,
    };
  });
</script>

<div class="relative">
  <div
    bind:this={box}
    bind:clientWidth={width}
    class="w-full overflow-hidden"
    style:height="{HEIGHT}px"
    role="img"
    aria-label="{reading.label}. {summary}"
    onpointerleave={() => (near = undefined)}
  ></div>
  {#if shown && near}
    <div
      aria-hidden="true"
      class="pointer-events-none absolute top-1 z-10 rounded-lg border border-hairline bg-raised px-2.5 py-1.5 text-[13px]/5 whitespace-nowrap shadow-sm"
      style={shown.end
        ? `right:${width - near.left - gutter + 12}px`
        : `left:${near.left + gutter + 12}px`}
    >
      <p class="text-[15px]/5 font-medium">{shown.value}</p>
      {#if shown.range}<p class="text-muted">{shown.range}</p>{/if}
      <p class="text-muted">{shown.time}</p>
    </div>
  {/if}
</div>

<style>
  div :global(.u-hz .u-cursor-x) {
    border-right: 1px solid var(--color-border-strong);
  }
</style>
