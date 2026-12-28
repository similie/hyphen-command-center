<script lang="ts">
  import { page } from "$app/state";
  import DeviceFirmwareEditor from "./DeviceFirmwareEditor.svelte";
  import DeviceProfileEditor from "./DeviceProfileEditor.svelte";

  let activeUrl = $derived(page.url.pathname);
</script>

{#if activeUrl.includes("devices/firmware")}
  <DeviceFirmwareEditor />
{:else}
  <DeviceProfileEditor />
{/if}
