<script lang="ts" module>
  export type Point = { at: number; value: number | null };
</script>

<script lang="ts">
  import { _t } from "$lib";
  import { formatNumber, withUnit, type Reading } from "$lib/highlights";
  import { locale } from "svelte-i18n";
  /** One value over time. Moments without a reading stay empty. */
  let {
    points,
    reading,
    from,
    to,
  }: {
    /** Oldest first. */
    points: Point[];
    reading: Pick<Reading, "label" | "unit" | "decimals" | "show">;
    from: number;
    to: number;
  } = $props();

  const WIDTH = 600;
  const HEIGHT = 110;
  const known = $derived(
    points.filter((p): p is { at: number; value: number } => p.value !== null),
  );
  const bars = $derived(reading.show === "bar");
  const low = $derived(Math.min(...known.map((p) => p.value)));
  const high = $derived(Math.max(...known.map((p) => p.value)));
  const floor = $derived(bars ? Math.min(0, low) : low);
  const range = $derived((bars ? Math.max(0, high) : high) - floor || 1);
  const x = (at: number) => ((at - from) / (to - from)) * WIDTH;
  const y = (value: number) =>
    HEIGHT - 6 - ((value - floor) / range) * (HEIGHT - 12);

  /** A gap much longer than usual means the device was silent. */
  const usual = $derived.by(() => {
    const steps = points.slice(1).map((p, i) => p.at - points[i].at);
    return steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? 0;
  });
  const lines = $derived.by(() => {
    const parts: { at: number; value: number }[][] = [[]];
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
  const words = (value: number) =>
    withUnit(formatNumber(value, reading, $locale ?? undefined), reading.unit);
  const thick = $derived(Math.max(1.5, Math.min(14, x(from + usual) * 0.7)));
</script>

{#if known.length}
  {@const summary = $_t("Between {low} and {high} in the last 24 hours", {
    values: { low: words(low), high: words(high) },
  })}
  <svg
    viewBox="0 0 {WIDTH} {HEIGHT}"
    preserveAspectRatio="none"
    class="block h-[110px] w-full"
    role="img"
    aria-label="{reading.label}. {summary}"
  >
    {#if bars}
      {#each known as point (point.at)}
        <rect
          x={x(point.at) - thick / 2}
          width={thick}
          y={Math.min(y(point.value), y(0))}
          height={Math.abs(y(point.value) - y(0))}
          class="fill-on"
        />
      {/each}
    {:else}
      {#each lines as line (line[0].at)}
        <path
          d="M{line.map((p) => `${x(p.at)},${y(p.value)}`).join('L')}{line.length ===
          1
            ? 'h.01'
            : ''}"
          class="fill-none stroke-on"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          vector-effect="non-scaling-stroke"
        />
      {/each}
    {/if}
  </svg>
  <p class="mt-2 text-[13px]/5 text-muted" aria-hidden="true">{summary}</p>
{/if}
