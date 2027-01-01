<script lang="ts">
  import Look from "$components/history/Look.svelte";
  import RangeBar from "$components/history/RangeBar.svelte";
  import { Button, Panel, Tabs } from "$components/ui";
  import {
    _t,
    DeviceModel,
    preferences,
    type IDevice,
    type IHighlight,
    type ISite,
  } from "$lib";
  import type { Reading } from "$lib/highlights";
  import { MOST_LINES, type Range } from "$lib/history";
  import { firstLines, valuesOf } from "$lib/site-readings";
  import { zoneFor } from "$lib/time-zones";
  import type { ComponentProps } from "svelte";
  /** What the devices of a site measure, in one graph. */
  let {
    site,
    here,
    highlights,
  }: {
    site: ISite;
    here: { device: Pick<IDevice, "id" | "name">; readings: Reading[] }[];
    highlights: IHighlight[];
  } = $props();
  const id = $props.id();

  let range = $state<Range>("day");
  let on = $state<string>();
  let around = $state.raw<ComponentProps<typeof RangeBar>["around"]>();
  let busy = $state(true);

  const values = $derived(valuesOf(here, highlights));
  let picked = $state("");
  const value = $derived(values.find((one) => one.id === picked) ?? values[0]);

  /** Who is in the graph of each value. It stays so while the page looks again every minute. */
  let chosen = $state.raw<Record<string, string[]>>({});
  /** Somebody took them out, so they aren't in the next graph either. */
  const hidden = new Set<string>();
  $effect.pre(() => {
    if (value && !chosen[value.id])
      chosen = { ...chosen, [value.id]: firstLines(value.lines, MOST_LINES, hidden) };
  });
  const keys = $derived((value && chosen[value.id]) ?? []);
  const shown = $derived(value?.lines.filter(({ key }) => keys.includes(key)) ?? []);
  const rest = $derived(value?.lines.filter(({ key }) => !keys.includes(key)) ?? []);
  const set = (key: string, show: boolean) => {
    if (!value) return;
    if (show) hidden.delete(key);
    else hidden.add(key);
    const others = shown.map((one) => one.key).filter((one) => one !== key);
    chosen = { ...chosen, [value.id]: show ? [...others, key] : others };
  };

  const lines = $derived(
    shown.map(({ key, device, label, reading }) => ({
      key,
      label,
      reading,
      href: `/devices/${device}`,
      ask: (query: { reading: string; range: Range; on?: string }) =>
        new DeviceModel().history({ device, ...query }),
    })),
  );
</script>

{#if value}
  <Panel title={$_t("Readings")} flush>
    {#if values.length > 1}
      <div class="px-3.5">
        <Tabs
          label={$_t("Readings")}
          tabs={values.map(({ id, name }) => ({ value: id, label: name }))}
          panel={id}
          bind:current={() => value.id, (id) => (picked = id)}
        />
      </div>
    {/if}
    <div
      {id}
      class="p-3.5"
      role={values.length > 1 ? "tabpanel" : undefined}
      aria-label={values.length > 1 ? value.name : undefined}
    >
      {#if values.length === 1}<p class="mb-3 font-medium">{value.name}</p>{/if}
      <RangeBar bind:range bind:on {around} {busy} controls="{id}-graph" />
      <div id="{id}-graph" class="mt-4">
        {#if lines.length}
          <Look
            {lines}
            {range}
            {on}
            units={$preferences.units}
            timesIn={zoneFor(site.timezone, $preferences.times)}
            bind:busy
            onlook={(found) => (around = found)}
            onhide={(key) => set(key, false)}
            follow
          />
        {/if}
      </div>
      {#if rest.length}
        <div class="mt-3 border-t border-hairline pt-3">
          <p class="text-[13px]/5 text-muted">
            {lines.length >= MOST_LINES
              ? $_t("A graph shows {most} at once. Hide one to see another.", {
                  values: { most: MOST_LINES },
                })
              : $_t("Not in the graph")}
          </p>
          <div class="mt-1 flex flex-wrap gap-x-5">
            {#each rest as { key, label } (key)}
              <Button
                kind="text"
                disabled={lines.length >= MOST_LINES}
                onclick={() => set(key, true)}
                ><span class="sr-only">{$_t("Show")}&nbsp;</span>{label}</Button
              >
            {/each}
          </div>
        </div>
      {/if}
    </div>
  </Panel>
{/if}
