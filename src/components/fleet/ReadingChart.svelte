<script lang="ts" module>
  export type Point = { at: number; value: number | null };
</script>

<script lang="ts">
  import { _t, preferences } from "$lib";
  import { wordsFor, type Reading } from "$lib/highlights";
  import { timeIn } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** One value over time. Moments without a reading stay empty. */
  let {
    points,
    reading,
    from,
    to,
    zone = "",
    mark,
    asSet = false,
  }: {
    /** Oldest first. */
    points: Point[];
    reading: Pick<Reading, "label" | "unit" | "decimals" | "show">;
    from: number;
    to: number;
    /** With a time zone it is taller, and shows the hours and the scale. */
    zone?: string;
    /** A moment to point at. */
    mark?: number;
    /** In the unit it was set up with. */
    asSet?: boolean;
  } = $props();

  const WIDTH = 600;
  const HEIGHT = 110;
  type Known = { at: number; value: number };
  const known = $derived(points.filter((p): p is Known => p.value !== null));
  const bars = $derived(reading.show === "bar");
  const low = $derived(Math.min(...known.map((p) => p.value)));
  const high = $derived(Math.max(...known.map((p) => p.value)));
  const flat = $derived(!bars && low === high);
  const floor = $derived(bars ? Math.min(0, low) : flat ? low - 1 : low);
  const top = $derived(bars ? Math.max(0, high) : flat ? high + 1 : high);
  const range = $derived(top - floor || 1);
  const x = (at: number) => ((at - from) / (to - from)) * WIDTH;
  const y = (value: number) =>
    HEIGHT - 6 - ((value - floor) / range) * (HEIGHT - 12);

  /** A gap much longer than usual means the device was silent. */
  const usual = $derived.by(() => {
    const steps = points.slice(1).map((p, i) => p.at - points[i].at);
    return steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? 0;
  });
  const lines = $derived.by(() => {
    const parts: Known[][] = [[]];
    let before: Point | undefined;
    for (const point of points) {
      const broken =
        point.value === null || (before && point.at - before.at > usual * 3);
      if (broken) parts.push([]);
      if (point.value !== null)
        parts.at(-1)!.push({ at: point.at, value: point.value });
      before = point;
    }
    return parts.filter((part) => part.length);
  });
  const along = (line: Known[]) =>
    line.map((p) => `${x(p.at)},${y(p.value)}`).join("L");
  // Another unit moves the scale and not the line.
  const { number, words } = $derived(
    wordsFor(reading, asSet ? "set" : $preferences.units, $locale ?? undefined),
  );
  const thick = $derived(Math.max(1.5, Math.min(14, x(from + usual) * 0.7)));

  const hours = $derived(
    zone
      ? [0, 0.25, 0.5, 0.75, 1].map((part) =>
          timeIn(zone, from + (to - from) * part, $locale ?? undefined),
        )
      : [],
  );
  /** The reading under the pointer. */
  let near = $state<Known>();
  const point = (event: PointerEvent) => {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    const at = from + ((event.clientX - box.left) / box.width) * (to - from);
    near = known.reduce((best, one) =>
      Math.abs(one.at - at) < Math.abs(best.at - at) ? one : best,
    );
  };
</script>

{#if known.length}
  {@const summary = $_t("Between {low} and {high} in the last 24 hours", {
    values: { low: words(low), high: words(high) },
  })}
  <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
    <svg
      viewBox="0 0 {WIDTH} {HEIGHT}"
      preserveAspectRatio="none"
      class="block w-full touch-pan-y {zone ? 'h-[180px]' : 'h-[110px]'}"
      role="img"
      aria-label="{reading.label}. {summary}"
      onpointermove={zone ? point : undefined}
      onpointerleave={() => (near = undefined)}
    >
      {#if zone}
        {#each [6, HEIGHT / 2, HEIGHT - 6] as height (height)}
          <line
            x1="0"
            x2={WIDTH}
            y1={height}
            y2={height}
            class="stroke-hairline"
            vector-effect="non-scaling-stroke"
          />
        {/each}
      {/if}
      {#if bars}
        <!-- Two messages can come in at the same moment. -->
        {#each known as point, i (i)}
          <rect
            x={x(point.at) - thick / 2}
            width={thick}
            y={Math.min(y(point.value), y(0))}
            height={Math.abs(y(point.value) - y(0))}
            class="fill-on"
          />
        {/each}
      {:else}
        {#each lines as line, i (i)}
          {#if zone && line.length > 1}
            <path
              d="M{x(line[0].at)},{HEIGHT - 6}L{along(line)}L{x(
                line.at(-1)!.at,
              )},{HEIGHT - 6}Z"
              class="fill-on/20"
            />
          {/if}
          <path
            d="M{along(line)}{line.length === 1 ? 'h.01' : ''}"
            class="fill-none stroke-on"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            vector-effect="non-scaling-stroke"
          />
        {/each}
      {/if}
      {#if mark !== undefined}
        <line
          x1={x(mark)}
          x2={x(mark)}
          y1="0"
          y2={HEIGHT}
          class="stroke-ink"
          stroke-width="1.5"
          vector-effect="non-scaling-stroke"
        />
      {/if}
      {#if near}
        <line
          x1={x(near.at)}
          x2={x(near.at)}
          y1="0"
          y2={HEIGHT}
          class="stroke-border-strong"
          vector-effect="non-scaling-stroke"
        />
      {/if}
    </svg>
    {#if zone}
      <div
        aria-hidden="true"
        class="flex flex-col justify-between text-right text-[13px]/5 text-muted"
      >
        <span>{number(flat ? high : top)}</span>
        {#if !flat}<span>{number(floor)}</span>{/if}
      </div>
      <div
        aria-hidden="true"
        class="mt-1 flex justify-between text-[13px]/5 text-muted"
      >
        {#each hours as hour, i (i)}
          <span class={i % 2 ? "max-[480px]:hidden" : ""}>{hour}</span>
        {/each}
      </div>
    {/if}
  </div>
  <p class="mt-2 text-[13px]/5 text-muted" aria-hidden="true">
    {near && zone
      ? `${timeIn(zone, near.at, $locale ?? undefined)}, ${words(near.value)}`
      : summary}
  </p>
{/if}
