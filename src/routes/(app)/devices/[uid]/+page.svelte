<script lang="ts">
  import { page } from "$app/state";
  import { DeviceFlashTools } from "$components";
  import DeviceViewPage from "$components/models/current/devices/DeviceViewPage.svelte";
  import { Button, Drawer } from "$components/ui";
  import { Page } from "$layouts";
  import { _t, siteUser, UserRoles } from "$lib";
  let flashing = $state(page.url.searchParams.get("open") === "flash");
  let device = $state(page.data.device);
  // "Find a device" goes from one device straight to another.
  $effect.pre(() => {
    if (page.data.device) device = page.data.device;
  });
</script>

<Page
  title={device.name || $_t("Device")}
  back={{ href: "/devices", label: $_t("Devices") }}
>
  {#snippet actions()}
    {#if $siteUser && $siteUser.role >= UserRoles.MANAGER}
      <Button kind="main" onclick={() => (flashing = true)}
        >{$_t("Flash utilities")}</Button
      >
    {/if}
  {/snippet}
  {#key device.id}
    <DeviceViewPage {device} />
  {/key}
</Page>

<Drawer bind:open={flashing} wide title={$_t("Flash utilities")}>
  <DeviceFlashTools {device} />
</Drawer>
