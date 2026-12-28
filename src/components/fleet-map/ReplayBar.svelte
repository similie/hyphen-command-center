<script lang="ts">
  import { Button } from "$components/ui";
  import { _t, clock } from "$lib";
  import { STEPS } from "$lib/fleet-map/replay";
  import type { Fleet } from "$lib/open-fleet.svelte";
  import { offsetIn, timeIn } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** The last 24 hours of the fleet: play it, or go to any half hour. */
  let { fleet, zone, title }: { fleet: Fleet; zone: string; title: string } =
    $props();

  const HEIGHT = 50;
  const time = (at: number) => timeIn(zone, at, $locale ?? undefined);
  const when = $derived(fleet.isNow ? $_t("Now") : time(fleet.at));
  const offset = $derived(offsetIn(zone, fleet.at));
  const hours = $derived(
    new Intl.NumberFormat($locale ?? undefined).format((STEPS - fleet.step) / 2),
  );
  type Bar = (typeof fleet.bars)[number];
  const tall = (some: number, { online, attention, offline }: Bar) =>
    some ? Math.max(4, (some / (online + attention + offline)) * HEIGHT) : 0;
  const start = $derived(fleet.replay?.moments[0] ?? $clock);
  const moments = $derived(
    [0, 1, 2, 3, 4].map((part) =>
      part === 4 ? $_t("Now") : time(start + part * 6 * 3_600_000),
    ),
  );
</script>

<section
  aria-label={$_t("Replay")}
  class="grid grid-cols-[minmax(0,1fr)] rounded-xl border border-hairline bg-raised min-[700px]:grid-cols-[auto_minmax(0,1fr)]"
>
  <div
    class="flex items-center gap-3 border-hairline p-3.5 max-[699px]:flex-wrap max-[699px]:border-b min-[700px]:border-r"
  >
    <button
      type="button"
      class="grid size-12 flex-none place-items-center rounded-full border border-hairline bg-raised hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-45"
      disabled={!fleet.replay}
      aria-label={fleet.playing ? $_t("Pause") : $_t("Play the last 24 hours")}
      onclick={fleet.playing ? fleet.pause : fleet.play}
    >
      <svg viewBox="0 0 16 16" class="size-4 fill-current" aria-hidden="true">
        <path
          d={fleet.playing ? "M3 2h4v12H3zM9 2h4v12H9z" : "M4 1.5v13l10-6.5z"}
        />
      </svg>
    </button>
    <div class="min-w-[104px]">
      <p class="text-xl/6 font-medium tabular-nums">{when}</p>
      <p class="text-[13px]/5 text-muted tabular-nums">
        {fleet.isNow
          ? `${time($clock)} ${offset}`
          : $_t("{zone}, {hours} h ago", { values: { zone: offset, hours } })}
      </p>
    </div>
    {#if fleet.layers.length}
      <select
        class="control w-[176px]! min-w-0 truncate pr-9! max-[699px]:w-full!"
        aria-label={$_t("Layer on the map")}
        value={fleet.layer ? String(fleet.layer.id) : ""}
        onchange={(event) => fleet.choose(event.currentTarget.value)}
      >
        <option value="">{$_t("Devices only")}</option>
        {#each fleet.layers as layer (layer.id)}
          <option value={String(layer.id)}>{layer.name}</option>
        {/each}
      </select>
    {/if}
  </div>
  <div class="tape relative min-w-0 px-3.5 pt-3 pb-2">
    {#if fleet.replay}
      <div class="flex h-[50px] gap-[3px]" aria-hidden="true">
        {#each fleet.bars as bar, i (i)}
          <span
            class="flex min-w-0 flex-1 flex-col gap-0.5 {i < fleet.step
              ? ''
              : 'opacity-35'}"
          >
            {#if bar.offline}
              <i
                class="rounded-[2px] bg-offline"
                style="height:{tall(bar.offline, bar)}px"
              ></i>
            {/if}
            {#if bar.attention}
              <i
                class="rounded-[2px] bg-warn"
                style="height:{tall(bar.attention, bar)}px"
              ></i>
            {/if}
            {#if bar.online}
              <i
                class="flex-1 rounded-[2px] {i < fleet.step
                  ? 'bg-fill'
                  : 'bg-border-strong'}"
              ></i>
            {/if}
          </span>
        {/each}
      </div>
      <span
        aria-hidden="true"
        class="pointer-events-none absolute top-1.5 h-[62px] w-0.5 -translate-x-1/2 bg-ink after:absolute after:-bottom-1 after:-left-1 after:size-2.5 after:rounded-full after:bg-ink"
        style="left:calc(14px + (100% - 28px) * {fleet.step / STEPS})"
      ></span>
      <input
        type="range"
        min="0"
        max={STEPS}
        step="1"
        class="absolute inset-0 size-full cursor-ew-resize opacity-0"
        aria-label={$_t("Time, last 24 hours")}
        aria-valuetext="{when}, {title}"
        value={fleet.step}
        oninput={(event) => fleet.goTo(event.currentTarget.valueAsNumber)}
      />
      <div
        class="mt-2 flex justify-between text-[13px]/5 text-muted tabular-nums"
        aria-hidden="true"
      >
        {#each moments as moment, i (i)}
          <span class={i % 2 ? "max-[480px]:hidden" : ""}>{moment}</span>
        {/each}
      </div>
    {:else if fleet.replayFailed}
      <div
        class="flex h-full flex-wrap items-center gap-x-4 gap-y-2 text-muted"
      >
        {$_t("The last 24 hours did not load.")}
        <Button onclick={fleet.loadReplay}>{$_t("Try again")}</Button>
      </div>
    {:else}
      <span
        role="status"
        class="block h-[50px] animate-pulse rounded-md bg-hairline/50"
        ><span class="sr-only">{$_t("Loading")}</span></span
      >
      <div class="mt-2 h-5"></div>
    {/if}
  </div>
</section>

<style>
  .tape:focus-within:has(:focus-visible) {
    outline: 2px solid var(--color-brand-text);
    outline-offset: -3px;
    border-radius: 12px;
  }
</style>
