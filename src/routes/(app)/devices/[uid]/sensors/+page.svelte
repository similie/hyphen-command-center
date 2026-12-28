<script lang="ts">
  import AddSensor from "$components/device/AddSensor.svelte";
  import OnDevice from "$components/device/OnDevice.svelte";
  import StandsOut from "$components/device/StandsOut.svelte";
  import WithoutMeaning from "$components/device/WithoutMeaning.svelte";
  import { Columns } from "$layouts";
  import { openDevice } from "$lib/open-device.svelte";
  const { manages } = openDevice();
</script>

<Columns>
  {#snippet main()}<OnDevice />{/snippet}
  {#snippet side()}
    {#if manages}
      <StandsOut />
      <AddSensor />
    {/if}
    <WithoutMeaning />
  {/snippet}
</Columns>
