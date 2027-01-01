<script lang="ts">
  import Details from "$components/device/Details.svelte";
  import Events from "$components/device/Events.svelte";
  import PublicPage from "$components/device/PublicPage.svelte";
  import Readings from "$components/device/Readings.svelte";
  import Visits from "$components/device/Visits.svelte";
  import Vitals from "$components/device/Vitals.svelte";
  import { Columns } from "$layouts";
  import { openDevice } from "$lib/open-device.svelte";

  const open = openDevice();
</script>

<Columns>
  {#snippet main()}
    <Readings />
    <Events />
  {/snippet}
  {#snippet side()}
    <Details />
    <Vitals />
    {#if open.manages}
      <PublicPage />
      <Visits />
    {/if}
  {/snippet}
</Columns>
