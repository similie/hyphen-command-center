<script lang="ts">
  import { Status } from "$components/ui";
  import { _t, clock, DeviceModel, type IDevice, type IDeviceProblem } from "$lib";
  import { SHORT } from "$lib/problems";
  import { profileExpireTime } from "$lib/stores/deviceProfiles";
  let {
    device,
    problems = [],
  }: {
    device: IDevice;
    /** The open problems of this device. */
    problems?: IDeviceProblem[];
  } = $props();
  const trouble = $derived(problems.find(({ kind }) => kind !== "offline"));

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
{:else if online && trouble}
  <Status kind="attention"
    >{$_t("Online, {problem}", {
      values: { problem: $_t(SHORT[trouble.kind]) },
    })}</Status
  >
{:else if online}
  <Status kind="online">{$_t("Online")}</Status>
{:else}
  <Status kind="offline">{$_t("Offline")}</Status>
{/if}
