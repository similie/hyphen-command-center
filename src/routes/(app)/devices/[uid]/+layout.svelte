<script lang="ts">
  import { page } from "$app/state";
  import DevicePage from "$components/device/DevicePage.svelte";
  import { siteUser, UserRoles } from "$lib";
  let { children } = $props();
  const manages = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.MANAGER,
  );
  // An error page has no device. Then keep showing the one that was here.
  let device = $state.raw(page.data.device);
  $effect.pre(() => {
    if (page.data.device) device = page.data.device;
  });
</script>

{#key `${device.id} ${manages}`}
  <DevicePage {device} {manages}>{@render children()}</DevicePage>
{/key}
