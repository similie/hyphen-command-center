<script lang="ts">
  import { Button, Panel } from "$components/ui";
  import { _t } from "$lib";
  import type { State } from "$lib/fleet-map/replay";
  import type { Fleet } from "$lib/open-fleet.svelte";
  import Cells from "./Cells.svelte";
  import WeekChart from "./WeekChart.svelte";
  /** How many devices are online, and which ones aren't. */
  let { fleet }: { fleet: Fleet } = $props();
  const counts = $derived(fleet.countsOf(fleet.scope));
  /** In the order of now, so the cells keep their places in the replay. */
  const ORDER: State[] = ["online", "attention", "offline", "new"];
  const cells = $derived(
    ORDER.flatMap((state) =>
      fleet.scope.filter((device) => fleet.stateNow(device) === state),
    ),
  );
  const rows = $derived(
    [
      {
        label: "Offline",
        colour: "text-offline",
        count: counts.offline,
        href: "/events",
      },
      {
        label: "Online with a problem",
        colour: "text-warn",
        count: counts.attention,
        href: "/events",
      },
      { label: "Never connected", colour: "text-muted", count: counts.new },
    ].filter(({ count }) => count),
  );
</script>

<Panel title={fleet.site?.name ?? $_t("Fleet health")} flush>
  {#snippet aside()}
    <Button kind="text" href="/devices">{$_t("See devices")}</Button>
  {/snippet}
  <div class="p-3.5">
    <div class="mb-3 flex items-end gap-3.5">
      <p class="text-[46px]/[1.05] font-medium tracking-tight tabular-nums">
        {counts.online + counts.attention}<small class="ml-1 text-lg font-normal tracking-normal text-muted"
          >{$_t("of {total}", { values: { total: fleet.scope.length } })}</small
        >
      </p>
      <p class="pb-1 text-[13px]/5 text-muted">{$_t("online")}</p>
    </div>
    <Cells {fleet} devices={cells} />
    {#if rows.length}
      <dl class="mt-2 divide-y divide-hairline text-[13px]/5">
        {#each rows as { label, colour, count, href } (label)}
          <div class="flex justify-between py-1.5">
            <dt class={colour}>
              {#if href}<a class="link" {href}>{$_t(label)}</a>
              {:else}{$_t(label)}{/if}
            </dt>
            <dd>{count}</dd>
          </div>
        {/each}
      </dl>
    {/if}
  </div>
  {#if !fleet.site}<WeekChart weeks={fleet.weeks} />{/if}
</Panel>
