<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import RecordList from "$components/fleet/RecordList.svelte";
  import ForwarderForm from "$components/forwarders/ForwarderForm.svelte";
  import ForwarderRow from "$components/forwarders/ForwarderRow.svelte";
  import { Panel } from "$components/ui";
  import {
    _t,
    DeviceModel,
    ForwardersModel,
    ForwarderTemplatesModel,
    ForwardMapModel,
    SensorModel,
    SiteModel,
    type IForwarders,
  } from "$lib";
  import { scopeOf } from "$lib/forwarders";
  import { scopeWords } from "$lib/words";

  const load = async () => {
    const byName = { name: "ASC" } as const;
    const [all, templates, maps, site, sensor, latest] = await Promise.all([
      new ForwardersModel().find().sort({ createdAt: "ASC" }).fetch(),
      new ForwarderTemplatesModel().find().sort(byName).fetch(),
      new ForwardMapModel().find().fetch(),
      new SiteModel().find().sort(byName).fetch(),
      new SensorModel().find().sort(byName).fetch(),
      new DeviceModel().latest(),
    ]);
    const names = { site, sensor, device: latest.map(({ device }) => device) };
    const rows = all.map((forwarder) => ({
      ...forwarder,
      scope: scopeOf(forwarder, names),
    }));
    return {
      records: rows.filter(({ scope }) => scope.on !== "device"),
      single: rows.filter(({ scope }) => scope.on === "device"),
      all,
      names,
      templates,
      maps,
    };
  };
  let creating = $state(false);
  /** The one to change. A device's page links to it here. */
  const asked = $derived(page.url.searchParams.get("open"));
  const show = (id?: IForwarders["id"]) =>
    goto(id ? `?open=${id}` : page.url.pathname, {
      replaceState: true,
      noScroll: true,
      keepFocus: true,
    });
  const done = () => {
    creating = false;
    if (asked) show();
  };
</script>

<RecordList
  title={$_t("Forwarders")}
  lead={$_t(
    "Send data to other systems. Set a forwarder here for the whole fleet, a site, or every device with a given sensor, or on a single device.",
  )}
  create={{ label: $_t("Create a forwarder"), onclick: () => (creating = true) }}
  {load}
  empty={{
    title: $_t("Nothing is being sent on"),
    text: $_t(
      "Hyphen stores every message either way. Add a forwarder when another system needs the data too.",
    ),
  }}
>
  {#snippet row(forwarder, { templates, maps }, again)}
    <ForwarderRow
      {forwarder}
      {templates}
      {maps}
      scope={scopeWords(forwarder.scope)}
      onconfigure={() => show(forwarder.id)}
      onchanged={again}
    />
  {/snippet}
  {#snippet below({ single, all, names, templates, maps }, again)}
    {#if single.length}
      <Panel title={$_t("Set on one device")} flush>
        <ul class="divide-y divide-hairline">
          {#each single as forwarder (forwarder.id)}
            <ForwarderRow
              {forwarder}
              {templates}
              {maps}
              scope={scopeWords(forwarder.scope)}
              onconfigure={() => show(forwarder.id)}
              onchanged={again}
            />
          {/each}
        </ul>
      </Panel>
    {/if}
    {@const forwarder = all.find(({ id }) => id === asked)}
    {#if creating || forwarder}
      {#key asked}
        <ForwarderForm
          forwarder={creating ? undefined : forwarder}
          {templates}
          sites={names.site}
          sensors={names.sensor}
          devices={names.device}
          onsaved={again}
          onclose={done}
        />
      {/key}
    {/if}
  {/snippet}
</RecordList>
