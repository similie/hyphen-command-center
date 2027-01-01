<script lang="ts">
  import { page } from "$app/state";
  import OneRecord from "$components/fleet/OneRecord.svelte";
  import ProfileEditor from "$components/fleet/ProfileEditor.svelte";
  import {
    _t,
    CommandDescriptionModel,
    DeviceBuildSettings,
    DeviceModel,
    DeviceProfile,
    FirmwareModel,
    SourceRepository,
  } from "$lib";
  const load = async (id: string) => {
    const [profiles, repositories, devices, functions, own, finished] = await Promise.all([
      new DeviceProfile().find().fetch(),
      new SourceRepository().find().sort({ name: "ASC" }).fetch(),
      id === "new" ? [] : new DeviceModel().latest({ profile: id }),
      new CommandDescriptionModel().all(),
      id === "new" ? {} : new DeviceBuildSettings().counts(id),
      new FirmwareModel().all(),
    ]);
    return {
      record: profiles.find((one) => one.id === id),
      repositories,
      devices: devices.length,
      functions: functions.filter(({ profile }) => profile === id),
      own,
      finished: finished.versions,
    };
  };
</script>

<OneRecord
  id={page.params.id as string}
  {load}
  back={{ href: "/admin/devices", label: $_t("Device profiles") }}
>
  {#snippet editor({ record, ...found }, again)}
    <ProfileEditor profile={record} {...found} {again} />
  {/snippet}
</OneRecord>
