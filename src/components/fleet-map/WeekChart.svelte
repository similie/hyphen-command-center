<script lang="ts">
  import { _t, type WeekStreamCount } from "$lib";
  import { locale } from "svelte-i18n";
  /** How many messages came each day, this week and the three before it. */
  let { weeks }: { weeks: WeekStreamCount[] } = $props();

  const WIDTH = 254;
  const HEIGHT = 86;
  const today = $derived(new Date().toISOString().slice(0, 10));
  type Day = { week: string; day: string; stream_count: number };
  const lines = $derived.by(() => {
    const groups = new Map<string, Day[]>();
    for (const { week_label: week, stream_count } of weeks) {
      const before = groups.get(week) ?? [];
      // The name of the week is its first day. `date` moves with the time zone of the server.
      const day = new Date(Date.parse(week) + before.length * 86_400_000)
        .toISOString()
        .slice(0, 10);
      groups.set(week, [...before, { week, day, stream_count }]);
    }
    return [...groups.values()]
      .map((line) => line.filter(({ day }) => day <= today))
      .filter(({ length }) => length);
  });
  const most = $derived(Math.max(1, ...weeks.map((day) => day.stream_count)));
  const x = (i: number) => 4 + (i / 6) * (WIDTH - 8);
  const y = (count: number) => HEIGHT - 4 - (count / most) * (HEIGHT - 10);
  const now = $derived(lines.at(-1) ?? []);
  const count = (value: number) =>
    new Intl.NumberFormat($locale ?? undefined).format(value);
  const weekday = ({ day }: Day) =>
    new Intl.DateTimeFormat($locale ?? undefined, {
      weekday: "short",
      timeZone: "UTC",
    }).format(new Date(day));
  /** The words next to the lines, moved apart where they would touch. */
  const labels = $derived.by(() => {
    const all = lines
      .map((line, i) => ({
        weeks: lines.length - 1 - i,
        at: y(line.at(-1)!.stream_count),
      }))
      .sort((a, b) => a.at - b.at);
    all.forEach((one, i) => {
      if (i) one.at = Math.max(one.at, all[i - 1].at + 15);
    });
    const over = Math.max(0, (all.at(-1)?.at ?? 0) - HEIGHT);
    return all.map((one) => ({ ...one, at: one.at - over }));
  });
</script>

{#if now.length}
  <div class="flex items-center justify-between border-y border-hairline px-3.5 py-2">
    <h2 class="text-sm! font-medium! tracking-normal!">
      {$_t("Messages per day, UTC")}
    </h2>
    <span class="text-[13px]/5"
      >{$_t("{count} today", {
        values: { count: count(now.at(-1)!.stream_count) },
      })}</span
    >
  </div>
  <div class="p-3.5">
    <div class="flex gap-3">
      <svg
        viewBox="0 0 {WIDTH} {HEIGHT}"
        class="block min-w-0 flex-1"
        role="img"
        aria-label={$_t(
          "Messages for each day of this week and the three weeks before it, in UTC. {count} so far today.",
          { values: { count: count(now.at(-1)!.stream_count) } },
        )}
      >
        {#each [4, HEIGHT / 2, HEIGHT - 4] as height (height)}
          <line x1="0" x2={WIDTH} y1={height} y2={height} class="stroke-hairline" />
        {/each}
        {#each lines as line, i (line[0].week)}
          {@const current = i === lines.length - 1}
          <path
            d="M{line.map((day, j) => `${x(j)},${y(day.stream_count)}`).join('L')}"
            class="fill-none {current ? 'stroke-brand-text' : 'stroke-border-strong'}"
            stroke-width={current ? 2 : 1}
            opacity={current ? 1 : 0.85 - (lines.length - 2 - i) * 0.2}
            stroke-linejoin="round"
          />
        {/each}
        <circle
          cx={x(now.length - 1)}
          cy={y(now.at(-1)!.stream_count)}
          r="4"
          class="fill-brand-text"
        />
      </svg>
      <div class="relative w-12 flex-none text-right text-[13px]/4 text-muted" aria-hidden="true">
        {#each labels as one (one.weeks)}
          <span
            class="absolute right-0 -translate-y-1/2 whitespace-nowrap {one.weeks ? '' : 'text-ink'}"
            style="top:{(one.at / HEIGHT) * 100}%"
            >{one.weeks
              ? $_t("−{count} wk", { values: { count: one.weeks } })
              : $_t("now")}</span
          >
        {/each}
      </div>
    </div>
    <div
      class="mt-1.5 mr-15 flex justify-between text-[13px]/5 text-muted"
      aria-hidden="true"
    >
      {#each (lines[0] ?? []).filter((_, i) => i % 2 === 0) as day (day.day)}
        <span>{weekday(day)}</span>
      {/each}
    </div>
  </div>
{/if}
