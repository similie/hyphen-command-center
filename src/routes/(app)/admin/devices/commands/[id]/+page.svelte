<script lang="ts">
  import { page } from "$app/state";
  import FunctionEditor from "$components/fleet/FunctionEditor.svelte";
  import OneRecord from "$components/fleet/OneRecord.svelte";
  import { _t, CommandDescriptionModel, DeviceProfile } from "$lib";
  const load = async (id: string) => {
    const [all, profiles] = await Promise.all([
      new CommandDescriptionModel().all(),
      new DeviceProfile().find().sort({ name: "ASC" }).fetch(),
    ]);
    return { record: all.find((one) => one.id === id), profiles };
  };
</script>

<OneRecord
  id={page.params.id as string}
  {load}
  back={{ href: "/admin/devices/commands", label: $_t("Functions") }}
>
  {#snippet editor({ record, profiles }, again)}
    <FunctionEditor
      description={record}
      {profiles}
      name={page.url.searchParams.get("name") ?? ""}
      profile={page.url.searchParams.get("profile") ?? ""}
      {again}
    />
  {/snippet}
</OneRecord>
