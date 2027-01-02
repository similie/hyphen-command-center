<script lang="ts">
  import { Drawer, Tabs } from "$components/ui";
  import { _t, type IDevice } from "$lib";
  import type { DeviceUpdate } from "$lib/device-update.svelte";
  import { FinishedFirmware } from "$lib/finished.svelte";
  import { FlashSettings } from "$lib/flash-settings.svelte";
  import { DeviceProfileStore } from "$lib/stores/deviceProfiles";
  import { untrack } from "svelte";
  import OverTheAir from "./OverTheAir.svelte";
  import Usb from "./Usb.svelte";
  /** New firmware for one device, by cable or over the air. */
  let {
    device,
    update,
    open = $bindable(false),
  }: { device: IDevice; update: DeviceUpdate; open?: boolean } = $props();
  const id = $props.id();
  const profile = $derived(
    $DeviceProfileStore.find((one) => one.id === device.profile),
  );
  let way = $state("usb");
  let busy = $state(false);
  let settings = $state.raw<FlashSettings>();
  let finished = $state.raw<FinishedFirmware>();
  // The settings are asked anew each time, and stay while somebody switches between the two.
  // Before the window shows, or what has the keyboard would be replaced at once.
  $effect.pre(() => {
    if (!open) return;
    const found = profile;
    untrack(() => {
      settings = found && new FlashSettings(String(device.id), found);
      finished = found?.firmware
        ? new FinishedFirmware(device.identity, found.firmware)
        : undefined;
      way = update.now || (found?.cloudFlash && device.lastTouched) ? "air" : "usb";
    });
  });
</script>

<Drawer
  bind:open
  wide
  keep
  title={$_t("Flash {name}", { values: { name: device.name } })}
>
  <div class="grid gap-5">
    {#if profile?.cloudFlash && !busy}
      <Tabs
        label={$_t("How to flash")}
        tabs={[
          { value: "usb", label: $_t("USB") },
          { value: "air", label: $_t("Over the air") },
        ]}
        bind:current={way}
        panel="{id}-panel"
      />
    {/if}
    <div id="{id}-panel" class="grid gap-5">
      {#if way === "air" && profile && settings}
        <OverTheAir {device} {update} {profile} {settings} {finished} bind:busy />
      {:else}
        <Usb {device} {profile} {settings} {finished} bind:busy />
      {/if}
    </div>
  </div>
</Drawer>
