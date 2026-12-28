<script lang="ts">
  import { Button, Panel } from "$components/ui";
  import { _t, clock, siteUser, UserRoles } from "$lib";
  import type { Fleet } from "$lib/open-fleet.svelte";
  import { timeIn } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** The sites with their own time and how many devices are online. */
  let { fleet }: { fleet: Fleet } = $props();
  /** More than this don't fit next to each other. */
  const FIT = 24;
  const groups = $derived(
    (["online", "attention", "offline", "new"] as const).map((state) => ({
      state,
      colour: {
        online: "bg-on",
        attention: "bg-warn",
        offline: "bg-offline",
        new: "bg-border-strong",
      }[state],
    })),
  );
  const editable = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.MANAGER,
  );
</script>

<Panel title={$_t("Sites")} flush>
  {#snippet aside()}
    <Button kind="text" href="/sites">{$_t("See sites")}</Button>
  {/snippet}
  {#if fleet.sites.length}
    <ul class="divide-y divide-hairline">
      {#each fleet.sites as site (site.id)}
        {@const devices = fleet.of(site)}
        {@const counts = fleet.countsOf(devices)}
        <li>
          <a
            href="/?site={site.id}"
            data-sveltekit-noscroll
            data-sveltekit-keepfocus
            class="block px-3.5 py-3 no-underline hover:bg-tint"
          >
            <span class="flex justify-between gap-3">
              <b class="truncate font-medium text-base/6">{site.name}</b>
              <span class="text-muted tabular-nums"
                >{timeIn(site.timezone, fleet.isNow ? $clock : fleet.at, $locale ?? undefined)}</span
              >
            </span>
            {#if devices.length}
              <span class="mt-0.5 flex justify-between gap-3 text-[13px]/5">
                <span
                  >{$_t("{online} of {total} online", {
                    values: {
                      online: counts.online + counts.attention,
                      total: devices.length,
                    },
                  })}</span
                >
                {#if counts.offline}
                  <span class="text-offline"
                    >{$_t("{count} offline", { values: { count: counts.offline } })}</span
                  >
                {:else if counts.attention}
                  <span class="text-warn"
                    >{$_t("{count, plural, one {# needs} other {# need}} a look", {
                      values: { count: counts.attention },
                    })}</span
                  >
                {/if}
              </span>
              <span class="mt-2 flex h-1.5 gap-[3px]" aria-hidden="true">
                {#if devices.length <= FIT}
                  {#each devices as device (device.id)}
                    <i class="flex-1 rounded-[3px] {groups.find(({ state }) => state === fleet.stateOf(device))!.colour}"></i>
                  {/each}
                {:else}
                  {#each groups.filter(({ state }) => counts[state]) as { state, colour } (state)}
                    <i class="min-w-1.5 rounded-[3px] {colour}" style="flex-grow:{counts[state]};flex-basis:0"></i>
                  {/each}
                {/if}
              </span>
            {:else}
              <span class="text-[13px]/5 text-muted">{$_t("No devices here yet.")}</span>
            {/if}
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="p-3.5 text-[13px]/5 text-muted">
      {$_t("A site groups devices that belong together, and has its own time zone.")}
      {#if editable}
        <a class="link" href="/sites">{$_t("Create a site")}</a>
      {/if}
    </p>
  {/if}
  {#if fleet.sites.length && fleet.loose.length}
    <p class="border-t border-hairline p-3.5 text-[13px]/5">
      {$_t("{count, plural, one {# device} other {# devices}} without a site.", {
        values: { count: fleet.loose.length },
      })}
      {#if editable}
        <a class="link" href="/sites">{$_t("Put in a site")}</a>
      {/if}
    </p>
  {/if}
</Panel>
