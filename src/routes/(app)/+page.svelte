<script lang="ts">
  import {
    CreateNewDevice,
    DeviceFleetMap,
    DeviceIndexPage,
  } from "$components";
  import GetStarted from "$components/models/current/devices/GetStarted.svelte";
  import { Drawer, EmptyState, Panel } from "$components/ui";
  import { Columns, Page } from "$layouts";
  import {
    _t,
    DeviceModel,
    type IDevice,
    LocalSocket,
    siteUser,
    UserRoles,
  } from "$lib";
  import { onMount } from "svelte";

  const api = new DeviceModel();
  const editable = $derived(
    !!$siteUser && $siteUser.role >= UserRoles.MANAGER,
  );
  // Nothing was heard yet from any device.
  let starting = $state(false);
  let device = $state<IDevice>();
  let sensors = $state(0);
  let creating = $state(false);

  const look = async () => {
    const [newest] = await api
      .find()
      .sort({ lastTouched: { direction: "DESC", nulls: "LAST" } })
      .limit(1)
      .fetch();
    if (newest && !newest.lastTouched) {
      const [latest] = await api.latest({ device: String(newest.id) });
      sensors = latest?.sensors.length ?? 0;
    }
    device = newest;
    starting = !newest?.lastTouched;
  };
  const heard = () => {
    if (starting) look().catch(console.error);
  };
  onMount(() => {
    look().catch((e) => console.error("Error looking for devices", e));
    LocalSocket.instance.listen("devices", heard);
    return () => LocalSocket.instance.forget("devices", heard);
  });
</script>

<Page title={$_t("Fleet")}>
  <Columns>
    {#snippet main()}
      <Panel flush class="overflow-hidden">
        <div class="h-[min(680px,70vh)] min-h-80"><DeviceFleetMap /></div>
      </Panel>
    {/snippet}
    {#snippet side()}
      {#if !starting}
        <DeviceIndexPage />
      {:else if editable}
        <GetStarted {device} {sensors} oncreate={() => (creating = true)} />
      {:else}
        <Panel flush>
          <EmptyState
            title={$_t("No devices yet")}
            text={$_t("They appear here as soon as the first one reports.")}
          />
        </Panel>
      {/if}
    {/snippet}
  </Columns>
</Page>

<Drawer bind:open={creating} wide title={$_t("Create a device")}>
  <CreateNewDevice />
</Drawer>
