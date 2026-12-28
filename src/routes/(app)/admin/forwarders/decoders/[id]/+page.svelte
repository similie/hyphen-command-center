<script lang="ts">
  import { page } from "$app/state";
  import OneRecord from "$components/fleet/OneRecord.svelte";
  import DecoderEditor from "$components/forwarders/DecoderEditor.svelte";
  import {
    _t,
    DecoderModel,
    DeviceModel,
    ForwarderTemplatesModel,
  } from "$lib";
  const load = async (id: string) => {
    const [all, templates, latest] = await Promise.all([
      new DecoderModel().find().fetch(),
      new ForwarderTemplatesModel().find().fetch(),
      new DeviceModel().latest(),
    ]);
    return {
      record: all.find((one) => one.id === id),
      templates: templates.filter(({ decoderIds, transformerIds }) =>
        [...(decoderIds ?? []), ...(transformerIds ?? [])].includes(id as any),
      ),
      devices: latest.flatMap(({ message, device }) => (message ? device : [])),
    };
  };
</script>

<OneRecord
  id={page.params.id as string}
  {load}
  back={{ href: "/admin/forwarders/decoders", label: $_t("Decoders") }}
>
  {#snippet editor({ record, ...found }, again)}
    <DecoderEditor decoder={record} {...found} {again} />
  {/snippet}
</OneRecord>
