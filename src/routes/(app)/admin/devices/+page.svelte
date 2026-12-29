<script lang="ts">
  import RecordList from "$components/fleet/RecordList.svelte";
  import { Button } from "$components/ui";
  import {
    _t,
    DeviceModel,
    DeviceProfile,
    SourceRepository,
    type IDeviceProfile,
  } from "$lib";

  const load = async () => {
    const [records, repositories, devices] = await Promise.all([
      new DeviceProfile().find().sort({ name: "ASC" }).fetch(),
      new SourceRepository().find().fetch(),
      new DeviceModel().latest(),
    ]);
    const used = (id: IDeviceProfile["id"]) =>
      devices.filter(({ device }) => device.profile === id).length;
    return { records, repositories, used };
  };
</script>

<RecordList
  title={$_t("Device profiles")}
  lead={$_t(
    "A profile is the board and the firmware that runs on it. What a device measures comes from its sensors.",
  )}
  create={{ label: $_t("Create a profile"), href: "/admin/devices/new" }}
  {load}
  empty={{
    title: $_t("There are no profiles yet"),
    text: $_t(
      "A device needs one, so that Hyphen knows how to flash it and when it counts as offline.",
    ),
  }}
>
  {#snippet row(profile, { repositories, used })}
    <li class="item">
      <div class="min-w-0">
        <h2>
          <a class="link" href="/admin/devices/{profile.id}">{profile.name}</a>
        </h2>
        <p class="text-[13px]/5 text-muted">
          {#if profile.repository}
            <span class="break-words"
              >{repositories.find(({ id }) => id === profile.repository)
                ?.name ?? $_t("Its repository was deleted")}</span
            >,
          {/if}
          {$_t("{count, plural, =0 {no devices} one {# device} other {# devices}}", {
            values: { count: used(profile.id) },
          })}
        </p>
        <p class="mt-1.5 flex flex-wrap gap-x-[18px] gap-y-1 text-sm text-muted">
          <span
            >{$_t("Offline after")}
            <b class="font-medium text-ink"
              >{$_t("{minutes} min", {
                values: { minutes: profile.offline || 15 },
              })}</b
            ></span
          >
          <span
            >{$_t("Over-the-air flashing")}
            <b class="font-medium text-ink"
              >{profile.cloudFlash ? $_t("on") : $_t("off")}</b
            ></span
          >
          <span
            >{$_t("Sensors")}
            <b class="font-medium text-ink"
              >{profile.sensorLimit
                ? $_t("{most} at most", { values: { most: profile.sensorLimit } })
                : $_t("no limit")}</b
            ></span
          >
        </p>
      </div>
      <Button href="/admin/devices/{profile.id}"
        >{$_t("Configure")}<span class="sr-only">&nbsp;{profile.name}</span
        ></Button
      >
    </li>
  {/snippet}
</RecordList>
