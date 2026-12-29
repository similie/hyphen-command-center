<script lang="ts">
  import RecordList from "$components/fleet/RecordList.svelte";
  import FlowRow from "$components/flows/FlowRow.svelte";
  import NewFlow from "$components/flows/NewFlow.svelte";
  import {
    _t,
    ConnectionModel,
    DeviceModel,
    DeviceProfile,
    FlowModel,
    SensorModel,
    SiteModel,
    type FlowSummary,
    type FlowTemplate,
  } from "$lib";
  import { runningOf } from "$lib/flows/running";

  const load = async () => {
    const records = await new FlowModel().find().sort({ createdAt: "ASC" }).fetch();
    const [counts, templates, versions, connections, services, site, profile, sensor, device] = await Promise.all([
      // The list is useful without them too.
      new FlowModel().allLive().catch(() => ({}) as Record<string, FlowSummary>),
      new FlowModel().templates().catch(() => [] as FlowTemplate[]),
      runningOf(records),
      new ConnectionModel().all(),
      new ConnectionModel().services(),
      new SiteModel().find().fetch(),
      new DeviceProfile().find().fetch(),
      new SensorModel().find().fetch(),
      new DeviceModel().find().fetch(),
    ]);
    return { records, counts, templates, versions, connections, services, places: { site, profile, sensor, device } };
  };
  let creating = $state(false);
</script>

<RecordList
  title={$_t("Flows")}
  lead={$_t(
    "Draw what happens with the messages of your devices: change them, direct them, and send them to one system or to several.",
  )}
  create={{ label: $_t("Create a flow"), onclick: () => (creating = true) }}
  {load}
  empty={{
    title: $_t("No flows yet"),
    text: $_t(
      "A flow starts with a message from a device. You draw the steps it goes through, and nothing runs until you publish it.",
    ),
  }}
>
  {#snippet row(flow, { counts, versions, connections, places }, again)}
    <FlowRow
      {flow}
      version={versions.get(flow.version as string)}
      counts={counts[flow.id as string]}
      {connections}
      {places}
      onchanged={again}
    />
  {/snippet}
  {#snippet below({ records, templates, services, connections })}
    {#if creating}
      <NewFlow
        {templates}
        {services}
        {connections}
        names={records.map(({ name }) => name)}
        onclose={() => (creating = false)}
      />
    {/if}
  {/snippet}
</RecordList>
