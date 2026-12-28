<script lang="ts">
  import { Status } from "$components/ui";
  import { _t, clock, DeviceModel, type IDevice } from "$lib";
  import { profileExpireTime } from "$lib/stores/deviceProfiles";
  let { device }: { device: IDevice } = $props();

  // How long this kind of device may be quiet and still count as online.
  let minutes = $state<number>();
  $effect(() => {
    profileExpireTime(device).then((time) => (minutes = time));
  });
  const online = $derived.by(() => {
    $clock;
    return DeviceModel.isOnline(device.lastTouched, minutes);
  });
</script>

{#if !device.lastTouched}
  <Status kind="new">{$_t("Never connected")}</Status>
{:else if online}
  <Status kind="online">{$_t("Online")}</Status>
{:else}
  <Status kind="offline">{$_t("Offline")}</Status>
{/if}
