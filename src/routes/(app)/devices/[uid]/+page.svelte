<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { DeviceFlashTools } from "$components";
  import DeviceViewPage from "$components/models/current/devices/DeviceViewPage.svelte";
  import { Button, Drawer } from "$components/ui";
  import { Page } from "$layouts";
  import { _t, siteUser, UserRoles } from "$lib";
  if (!page.data.device) {
    goto("/devices");
  }
  let flashing = $state(false);
  let device = $state(page.data.device);
  // "Find a device" goes from one device straight to another.
  $effect.pre(() => {
    if (page.data.device) device = page.data.device;
  });
</script>

<Page
  title={device?.name || $_t("Device")}
  back={{ href: "/devices", label: $_t("Devices") }}
>
  {#snippet actions()}
    {#if $siteUser && $siteUser.role >= UserRoles.MANAGER}
      <Button kind="main" onclick={() => (flashing = true)}
        >{$_t("Flash utilities")}</Button
      >
    {/if}
  {/snippet}
  {#key device?.id}
    {#if device}<DeviceViewPage {device} />{/if}
  {/key}
</Page>

<Drawer bind:open={flashing} wide title={$_t("Flash utilities")}>
  {#if device}<DeviceFlashTools {device} />{/if}
</Drawer>
