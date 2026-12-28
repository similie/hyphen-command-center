<script lang="ts">
  import {
    _t,
    clock,
    DeviceModel,
    fleetCount,
    fleetQuiet,
    outage,
    quietSince,
    returned,
  } from "$lib";
  import { profileExpireTime } from "$lib/stores/deviceProfiles";
  /** How many devices are online, from the same numbers as the fleet page. */
  const MINUTE = 60_000;
  const NEWEST = 50;
  const api = new DeviceModel();
  let asked = 0;

  const findSilence = async () => {
    const devices = await api
      .find()
      .sort({ lastTouched: { direction: "DESC", nulls: "LAST" } })
      .limit(NEWEST)
      .fetch();
    const heard = await Promise.all(
      devices.map(async (device) => ({
        lastTouched: device.lastTouched,
        limit: await profileExpireTime(device),
      })),
    );
    fleetQuiet.set(quietSince(heard));
  };

  const look = () => {
    asked = Date.now();
    api
      .pullStatistics()
      .then(({ onlineDevices: online, totalDevices: total }) =>
        fleetCount.set({ online, total }),
      )
      .catch(() => fleetCount.set(undefined));
    findSilence().catch(() => fleetQuiet.set(null));
  };

  let times = $returned;
  let hidden = $state(document.hidden);
  $effect(() => {
    const back = $returned !== times;
    times = $returned;
    if ($outage || hidden) return;
    // Every five minutes is enough: a device counts as online for fifteen.
    const often = $fleetQuiet ? MINUTE : 5 * MINUTE;
    if (back || $clock - asked >= often) look();
  });
</script>

<svelte:document onvisibilitychange={() => (hidden = document.hidden)} />

{#if $fleetCount?.total}
  <span
    class="hidden items-center gap-2 text-sm font-medium whitespace-nowrap text-muted sm:inline-flex"
  >
    <span
      aria-hidden="true"
      class="size-[7px] rounded-full {$outage || $fleetQuiet
        ? 'border border-border-strong'
        : 'bg-on'}"
    ></span>
    {#if $outage}
      {$_t("Not live")}
    {:else if $fleetQuiet}
      {$_t("No messages")}
    {:else}
      {$_t("{online} of {total} online", {
        values: { online: $fleetCount.online, total: $fleetCount.total },
      })}
    {/if}
  </span>
{/if}
