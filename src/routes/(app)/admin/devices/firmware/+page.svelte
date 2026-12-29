<script lang="ts">
  import RecordList from "$components/fleet/RecordList.svelte";
  import { Button } from "$components/ui";
  import { _t, DeviceProfile, SourceRepository, UserRoles } from "$lib";
  const load = async () => {
    const [records, profiles] = await Promise.all([
      new SourceRepository().find().sort({ name: "ASC" }).fetch(),
      new DeviceProfile().find().fetch(),
    ]);
    return { records, profiles };
  };
</script>

<RecordList
  title={$_t("Firmware repositories")}
  lead={$_t("The git repositories your firmware is built from.")}
  create={{ label: $_t("Add a repository"), href: "/admin/devices/firmware/new" }}
  role={UserRoles.ADMIN}
  {load}
  empty={{
    title: $_t("There are no repositories yet"),
    text: $_t("Without one, no firmware can be built. Devices keep running."),
  }}
>
  {#snippet row(one, { profiles })}
    {@const used = profiles.filter(({ repository }) => repository === one.id)}
    <li class="item">
      <div class="min-w-0">
        <h2>
          <a class="link" href="/admin/devices/firmware/{one.id}">{one.name}</a>
        </h2>
        <p class="text-[13px]/5 break-all text-muted">
          <code>{one.url}</code>, <code>{one.branch}</code>
        </p>
        <p class="text-[13px]/5 text-muted">
          {used.length
            ? $_t("Used by {names}", {
                values: { names: used.map(({ name }) => name).join(", ") },
              })
            : $_t("No profile uses it")}
        </p>
      </div>
      <Button href="/admin/devices/firmware/{one.id}"
        >{$_t("Open")}<span class="sr-only">&nbsp;{one.name}</span></Button
      >
    </li>
  {/snippet}
</RecordList>
