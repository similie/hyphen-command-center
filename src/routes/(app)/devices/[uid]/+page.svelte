<script lang="ts">
  import Details from "$components/device/Details.svelte";
  import Events from "$components/device/Events.svelte";
  import Readings from "$components/device/Readings.svelte";
  import Vitals from "$components/device/Vitals.svelte";
  import { Columns } from "$layouts";
</script>

<Columns>
  {#snippet main()}
    <Readings />
    <Events />
  {/snippet}
  {#snippet side()}
    <Details />
    <Vitals />
  {/snippet}
</Columns>
