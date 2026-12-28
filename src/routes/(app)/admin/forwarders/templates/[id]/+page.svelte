<script lang="ts">
  import { page } from "$app/state";
  import OneRecord from "$components/fleet/OneRecord.svelte";
  import TemplateEditor from "$components/forwarders/TemplateEditor.svelte";
  import {
    _t,
    DecoderModel,
    ForwardersModel,
    ForwarderTemplatesModel,
    ForwardMapModel,
  } from "$lib";
  const load = async (id: string) => {
    const [all, maps, decoders, forwarders] = await Promise.all([
      new ForwarderTemplatesModel().find().fetch(),
      new ForwardMapModel().find().sort({ name: "ASC" }).fetch(),
      new DecoderModel().find().sort({ name: "ASC" }).fetch(),
      new ForwardersModel().find().fetch(),
    ]);
    return {
      record: all.find((one) => one.id === id),
      maps,
      decoders,
      forwarders: forwarders.filter(({ template }) => template === id),
    };
  };
</script>

<OneRecord
  id={page.params.id as string}
  {load}
  back={{ href: "/admin/forwarders/templates", label: $_t("Templates") }}
>
  {#snippet editor({ record, ...found }, again)}
    <TemplateEditor template={record} {...found} {again} />
  {/snippet}
</OneRecord>
