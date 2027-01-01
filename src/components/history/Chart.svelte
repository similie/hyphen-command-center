<script module lang="ts">
  import type { Reading, wordsFor } from "$lib/highlights";
  import type { Points } from "$lib/history";
  /** One line of a graph, or the bars of one. */
  export type Drawn = {
    key: string;
    label: string;
    reading: Pick<Reading, "id" | "unit" | "show">;
    history: Points;
    /** In the unit somebody wants to see. */
    words: ReturnType<typeof wordsFor>;
    /** Which colour. Without one it is the only thing to look at. */
    colour?: number;
  };
</script>

<script lang="ts">
  import {
    aligned,
    barsFit,
    besides,
    drawingOf,
    LINE_COLOURS,
    loneOnes,
    nearest,
    ticksOf,
    timeOf,
  } from "$lib/history";
  import { _t } from "$lib/i18n";
  import { isNight } from "$lib/theme";
  import { onMount } from "svelte";
  import { locale } from "svelte-i18n";
  import type uPlot from "uplot";
  import Swatch from "./Swatch.svelte";
  import "uplot/dist/uPlot.min.css";
  /** Readings over time on one scale: a line with the range around it, several lines, or bars. */
  let {
    lines,
    zone,
    summary,
    span = lines[0].history,
    times = true,
    moment = $bindable(),
    room = $bindable(0),
    least = 0,
    above,
    barred = $bindable(false),
  }: {
    lines: Drawn[];
    /** The one to show times in. */
    zone: string;
    /** What a screen reader says instead. */
    summary: string;
    /** From when to when. Graphs below each other need the same. */
    span?: { from: number; to: number };
    /** The times under it. Of graphs below each other only the last one has them. */
    times?: boolean;
    /** The time under the pointer. Graphs below each other share it. */
    moment?: number;
    /** How much its numbers need on the left. */
    room?: number;
    /** What the numbers of the graph above it or below it need. */
    least?: number;
    /** The one to look at. The others step back. */
    above?: string;
    /** Whether it has bars, which it only knows once it has a width. */
    barred?: boolean;
  } = $props();

  const PLOT = 206;
  const height = $derived(PLOT + (times ? 34 : 8));
  let box = $state<HTMLElement>();
  let Plot = $state.raw<typeof uPlot>();
  let plot = $state.raw<uPlot>();
  let width = $state(0);

  onMount(() => {
    // Only pages with a graph need it, and only in a browser.
    import("uplot").then(({ default: loaded }) => (Plot = loaded));
  });

  const main = $derived(lines[0].history);
  const bars = $derived(
    lines.every(({ reading, history }) => reading.show === "bar" && history.step !== "reading") &&
      barsFit(lines.length, main.at.length, width),
  );
  $effect(() => {
    barred = bars;
  });
  /** Each of these is a sum, and between two of them is nothing. */
  const sums = $derived(!bars && lines.every(({ history }) => history.overTime === "total"));
  const drawings = $derived(lines.map(({ history, words }) => drawingOf(history, words.of)));
  const language = $derived($locale ?? undefined);
  const ticks = $derived(
    times ? ticksOf({ ...main, ...span }, zone, Math.floor(width / 75), language) : [],
  );
  /** How high and how low it went is only readable around one line. */
  const band = $derived(lines.length === 1 && !bars ? drawings[0] : undefined);
  const data = $derived(
    aligned(
      drawings.map((drawing, i) => {
        const step = drawing.reach * 2;
        const { shift } = besides(lines.length, i);
        return {
          x: bars ? drawing.x.map((x) => x + shift * step) : drawing.x,
          columns: [
            ...(band ? [drawing.low ?? drawing.x.map(() => null), drawing.high ?? drawing.x.map(() => null)] : []),
            // The outline of nothing would look like a little.
            bars ? drawing.value.map((value) => value || null) : drawing.value,
          ],
        };
      }),
    ) as uPlot.AlignedData,
  );

  const token = (name: string) =>
    getComputedStyle(box!).getPropertyValue(`--color-${name}`).trim();
  const inkOf = ({ colour }: Drawn) =>
    token(colour === undefined ? "on" : `line-${(colour % LINE_COLOURS) + 1}`);
  /** From zero for bars. A line gets a little room, but not below a zero it never goes under. */
  const scale = (low: number | null, high: number | null): [number, number] => {
    if (low === null || high === null) return [0, 1];
    if (bars) return [Math.min(0, low), high > 0 ? high * 1.05 : low < 0 ? 0 : 1];
    const room = (high - low) * 0.08 || Math.abs(high) * 0.05 || 1;
    return [low >= 0 ? Math.max(0, low - room) : low - room, high + room];
  };

  const seriesOf = (line: Drawn, place: number): uPlot.Series => {
    const ink = inkOf(line);
    const again = (line.colour ?? 0) >= LINE_COLOURS;
    if (bars)
      return {
        ...(again
          ? { stroke: ink, width: 1.5, fill: `color-mix(in srgb, ${ink} 20%, transparent)` }
          : { fill: ink, width: 0 }),
        points: { show: false },
        paths: Plot!.paths.bars!({ size: [besides(lines.length, 0).width, 24], radius: [0.2, 0] }),
      };
    return {
      stroke: ink,
      width: 2,
      ...(again && { dash: [6, 4] }),
      points: {
        show: sums,
        size: 6,
        fill: ink,
        // A line can't show a reading with nothing beside it.
        filter: sums ? undefined : (u) => {
          const mine = (u.data[place] as (number | null | undefined)[]).flatMap((value, i) =>
            value === undefined ? [] : [{ value, i }],
          );
          return loneOnes(mine.map(({ value }) => value as number | null)).map((i) => mine[i].i);
        },
      },
    };
  };

  const options = (): uPlot.Options => {
    let own = 0;
    const font = `13px ${getComputedStyle(box!).fontFamily}`;
    const axis = {
      stroke: token("muted"),
      font,
      ticks: { show: false },
      grid: { stroke: token("hairline"), width: 1 },
    };
    const silent = { stroke: "transparent", points: { show: false } };
    return {
      width,
      height,
      ms: 1,
      legend: { show: false },
      // Only then it has measured its numbers.
      hooks: { ready: [() => (room = own)] },
      padding: [10, 8, times ? 0 : 8, 0],
      // What is under the pointer is drawn here, for all lines and for the graph below.
      cursor: { show: false },
      focus: { alpha: 0.2 },
      scales: {
        x: { range: () => [span.from, span.to] },
        y: { range: (_, low, high) => scale(low, high) },
      },
      axes: [
        {
          ...axis,
          show: times,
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
          values: (_, splits) =>
            splits.map((value) => value.toLocaleString(language, { maximumFractionDigits: 6 })),
          size: (_, values) => {
            own = 14 + 7.5 * Math.max(2, ...(values ?? []).map((value) => String(value).length));
            return Math.max(own, least);
          },
        },
      ],
      series: [
        {},
        ...(band ? [silent, silent] : []),
        ...lines.map((line, i) => seriesOf(line, i + (band ? 3 : 1))),
      ],
      bands: band?.low
        ? [{ series: [2, 1], fill: `color-mix(in srgb, ${inkOf(lines[0])} 16%, transparent)` }]
        : [],
    };
  };

  // Another theme, another width and another kind of graph each need a new one.
  $effect(() => {
    void $isNight;
    if (!Plot || !box || !width) return;
    const made = new Plot(options(), data, box);
    plot = made;
    return () => {
      plot = undefined;
      made.destroy();
    };
  });
  $effect(() => {
    if (!plot || lines.length < 2) return;
    const i = lines.findIndex(({ key }) => key === above);
    plot.setSeries(i < 0 ? (null as unknown as number) : i + 1, { focus: true });
  });

  // ---------- what is under the pointer
  /** It stands on a point, and not between two. */
  const follow = ({ clientX }: PointerEvent) => {
    if (!plot) return;
    const { left, width } = plot.over.getBoundingClientRect();
    const x = clientX - left;
    if (x < -12 || x > width + 12) return (moment = undefined);
    const at = plot.posToVal(x, "x");
    const points = drawings.flatMap((drawing) => {
      const i = nearest(drawing, at, Infinity);
      return i === undefined ? [] : [drawing.x[i]];
    });
    moment = points.sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
  };
  const shown = $derived.by(() => {
    if (!plot || moment === undefined) return undefined;
    const points = lines.flatMap((line, k) => {
      const at = nearest(drawings[k], moment!);
      if (at === undefined) return [];
      const { history, words } = line;
      const i = drawings[k].point[at];
      const [low, high] = [history.low?.[i], history.high?.[i]];
      return [
        {
          line,
          i,
          away: Math.abs(drawings[k].x[at] - moment!),
          left: plot!.valToPos(drawings[k].x[at], "x"),
          top: plot!.valToPos(drawings[k].value[at]!, "y"),
          value: words.words(history.value[i]!),
          range:
            lines.length === 1 && low != null && high != null && low !== high
              ? $_t("{low} to {high}", { values: { low: words.words(low), high: words.words(high) } })
              : "",
        },
      ];
    });
    const left = plot.valToPos(moment, "x");
    const [closest] = [...points].sort((a, b) => a.away - b.away);
    return {
      left,
      points,
      time: closest && timeOf(closest.line.history, closest.i, zone, language),
      end: left > plot.over.clientWidth / 2,
      offset: plot.over.offsetLeft,
      top: plot.over.offsetTop,
      high: plot.over.clientHeight,
      wide: plot.over.clientWidth,
    };
  });
</script>

<div class="relative">
  <div
    bind:this={box}
    bind:clientWidth={width}
    class="w-full touch-pan-y overflow-hidden"
    style:height="{height}px"
    role="img"
    aria-label="{lines.map(({ label }) => label).join(', ')}. {summary}"
    onpointermove={follow}
    onpointerdown={follow}
    onpointercancel={() => (moment = undefined)}
    onpointerleave={({ pointerType }) => {
      // A finger covers what it points at, so that stays until the next touch.
      if (pointerType === "mouse") moment = undefined;
    }}
  ></div>
  {#if shown}
    <div
      aria-hidden="true"
      class="pointer-events-none absolute"
      style="left:{shown.offset}px;top:{shown.top}px;width:{shown.wide}px;height:{shown.high}px"
    >
      <div
        class="absolute inset-y-0 border-l border-border-strong"
        style="left:{shown.left}px"
      ></div>
      {#if !bars}
        {#each shown.points as { line, left, top } (line.key)}
          <span
            class="absolute size-[11px] -translate-1/2 rounded-full border-2 border-raised"
            style="left:{left}px;top:{top}px;background:var(--color-{line.colour === undefined
              ? 'on'
              : `line-${(line.colour % LINE_COLOURS) + 1}`})"
          ></span>
        {/each}
      {/if}
      {#if shown.points.length}
        <div
          class="absolute top-0 z-10 max-w-[240px] rounded-lg border border-hairline bg-raised px-2.5 py-1.5 text-[13px]/5 whitespace-nowrap shadow-sm"
          style={shown.end
            ? `right:${shown.wide - shown.left + 12}px`
            : `left:${shown.left + 12}px`}
        >
          {#if lines.length === 1}
            <p class="text-[15px]/5 font-medium">{shown.points[0].value}</p>
            {#if shown.points[0].range}<p class="text-muted">{shown.points[0].range}</p>{/if}
          {:else}
            {#each shown.points as { line, value } (line.key)}
              <p class="flex items-center gap-2">
                <Swatch colour={line.colour} bar={bars} />
                <b class="font-medium">{value}</b>
                <span class="truncate text-muted">{line.label}</span>
              </p>
            {/each}
          {/if}
          <p class="text-muted">{shown.time}</p>
        </div>
      {/if}
    </div>
  {/if}
</div>
