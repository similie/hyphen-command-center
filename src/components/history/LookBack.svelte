<script lang="ts">
  import type { Range } from "$lib/history";
  import { _t } from "$lib/i18n";
  import type { Units } from "$lib/preferences";
  import type { ComponentProps } from "svelte";
  import Look, { type Line } from "./Look.svelte";
  import RangeBar from "./RangeBar.svelte";
  /** One reading over a day, a week, a month or a year, and everything before. Another one can come beside it. */
  let {
    line,
    others = [],
    units,
    timesIn,
  }: {
    line: Line;
    /** What it can be compared with. */
    others?: Line[];
    units?: Units | null;
    timesIn?: string;
  } = $props();
  const id = $props.id();

  // Another reading keeps the days that somebody is looking at.
  let range = $state<Range>("day");
  let on = $state<string>();
  let around = $state.raw<ComponentProps<typeof RangeBar>["around"]>();
  let busy = $state(true);

  let beside = $state("");
  const other = $derived(others.find(({ key }) => key === beside && key !== line.key));
  const lines = $derived(other ? [line, other] : [line]);
</script>

<RangeBar bind:range bind:on {around} {busy} controls={id} />
{#if others.some(({ key }) => key !== line.key)}
  <label class="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]/5 text-muted">
    {$_t("Compare with")}
    <select
      class="control w-auto! max-w-full min-w-[180px]"
      aria-controls={id}
      bind:value={() => other?.key ?? "", (key) => (beside = key)}
    >
      <option value="">{$_t("Nothing")}</option>
      {#each others.filter(({ key }) => key !== line.key) as { key, reading } (key)}
        <option value={key}>{reading.label}</option>
      {/each}
    </select>
  </label>
{/if}
<div {id} class="mt-4">
  <Look {lines} {units} {timesIn} {range} {on} bind:busy onlook={(found) => (around = found)} />
</div>
