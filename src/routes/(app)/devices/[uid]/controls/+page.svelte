<script lang="ts">
  import DeviceSettings from "$components/device/DeviceSettings.svelte";
  import Functions from "$components/device/Functions.svelte";
  import RecentCommands from "$components/device/RecentCommands.svelte";
  import Variables from "$components/device/Variables.svelte";
  import { Columns } from "$layouts";
</script>

<Columns>
  {#snippet main()}<Functions />{/snippet}
  {#snippet side()}
    <DeviceSettings />
    <Variables />
    <RecentCommands />
  {/snippet}
</Columns>
