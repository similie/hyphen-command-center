<script lang="ts">
  import { _t, clock, DeviceModel, type DeviceStatistics } from "$lib";
  /** How many devices are online, from the same numbers as the fleet page. */
  let numbers = $state<DeviceStatistics>();
  let asked = 0;

  $effect(() => {
    // Every five minutes is enough: a device counts as online for fifteen.
    if ($clock - asked < 5 * 60_000 || document.hidden) return;
    asked = $clock;
    new DeviceModel()
      .pullStatistics()
      .then((result) => (numbers = result))
      .catch(() => (numbers = undefined));
  });
</script>

{#if numbers?.totalDevices}
  <span
    class="hidden items-center gap-2 text-sm font-medium whitespace-nowrap text-muted sm:inline-flex"
  >
    <span aria-hidden="true" class="size-[7px] rounded-full bg-on"></span>
    {$_t("{online} of {total} online", {
      values: { online: numbers.onlineDevices, total: numbers.totalDevices },
    })}
  </span>
{/if}
