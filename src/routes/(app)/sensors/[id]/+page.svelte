<script lang="ts">
  import { page } from "$app/state";
  import Loaded from "$components/fleet/Loaded.svelte";
  import SensorEditor from "$components/fleet/SensorEditor.svelte";
  import { Button, EmptyState, Panel } from "$components/ui";
  import { Page } from "$layouts";
  import { _t, HighlightModel, SensorModel } from "$lib";

  const id = $derived(page.params.id as string);
  const load = async () => {
    const [sensors, usage, highlights] = await Promise.all([
      new SensorModel().find().fetch(),
      new SensorModel().usage(),
      new HighlightModel().all(),
    ]);
    return {
      sensor: sensors.find((sensor) => sensor.id === id),
      devices: usage[id] ?? 0,
      highlights,
      version: Date.now(),
    };
  };
</script>

{#key id}
  <Loaded {load} live={false}>
    {#snippet children({ sensor, devices, highlights, version }, again)}
      {#if !sensor && id !== "new"}
        <Page
          title={$_t("There is no such sensor")}
          back={{ href: "/sensors", label: $_t("Sensors") }}
        >
          <Panel>
            <EmptyState
              title={$_t("This sensor was deleted, or the address is wrong")}
              text={$_t("What the devices sent is still stored.")}
            >
              {#snippet actions()}
                <Button href="/sensors">{$_t("All sensors")}</Button>
              {/snippet}
            </EmptyState>
          </Panel>
        </Page>
      {:else}
        {#key version}
          <SensorEditor {sensor} {devices} {highlights} {again} />
        {/key}
      {/if}
    {/snippet}
  </Loaded>
{/key}
