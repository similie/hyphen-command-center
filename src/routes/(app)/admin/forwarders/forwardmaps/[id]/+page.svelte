<script lang="ts">
  import { page } from "$app/state";
  import OneRecord from "$components/fleet/OneRecord.svelte";
  import MapEditor from "$components/forwarders/MapEditor.svelte";
  import {
    _t,
    DeviceModel,
    ForwarderTemplatesModel,
    ForwardMapModel,
  } from "$lib";
  const load = async (id: string) => {
    const [all, templates, latest] = await Promise.all([
      new ForwardMapModel().find().fetch(),
      new ForwarderTemplatesModel().find().fetch(),
      new DeviceModel().latest(),
    ]);
    return {
      record: all.find((one) => one.id === id),
      templates: templates.filter(({ mapIds }) =>
        (mapIds as string[] | undefined)?.includes(id),
      ),
      latest: latest.filter(({ message }) => message),
    };
  };
</script>

<OneRecord
  id={page.params.id as string}
  {load}
  back={{ href: "/admin/forwarders/forwardmaps", label: $_t("Forward maps") }}
>
  {#snippet editor({ record, ...found }, again)}
    <MapEditor map={record} {...found} {again} />
  {/snippet}
</OneRecord>
