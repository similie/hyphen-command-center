<script lang="ts">
  import { page } from "$app/state";
  import OneRecord from "$components/fleet/OneRecord.svelte";
  import RepositoryEditor from "$components/fleet/RepositoryEditor.svelte";
  import { _t, DeviceProfile, SourceRepository } from "$lib";
  const load = async (id: string) => {
    const [all, profiles] = await Promise.all([
      new SourceRepository().find().fetch(),
      new DeviceProfile().find().fetch(),
    ]);
    return {
      record: all.find((one) => one.id === id),
      profiles: profiles.filter(({ repository }) => repository === id),
    };
  };
</script>

<OneRecord
  id={page.params.id as string}
  {load}
  back={{ href: "/admin/devices/firmware", label: $_t("Firmware repositories") }}
>
  {#snippet editor({ record, profiles }, again)}
    <RepositoryEditor repository={record} {profiles} {again} />
  {/snippet}
</OneRecord>
