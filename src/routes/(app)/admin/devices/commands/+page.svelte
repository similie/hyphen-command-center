<script lang="ts">
  import RecordList from "$components/fleet/RecordList.svelte";
  import { Button } from "$components/ui";
  import { _t, CommandDescriptionModel, DeviceConfigActionType } from "$lib";
  import { DeviceProfileStore } from "$lib/stores/deviceProfiles";

  const load = async () => {
    const all = await new CommandDescriptionModel().all();
    return {
      records: [...all].sort(
        (a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name),
      ),
    };
  };
</script>

<RecordList
  title={$_t("Functions")}
  lead={$_t(
    "What the functions and variables of your devices do, what to type for them and what their answers mean. A device says itself which ones it has.",
  )}
  create={{ label: $_t("Describe a function"), href: "/admin/devices/commands/new" }}
  {load}
  empty={{
    title: $_t("Nothing is described yet"),
    text: $_t(
      "Functions still work without it. Then people see the plain name, and the answer as it came.",
    ),
  }}
>
  {#snippet row(one)}
    <li class="item">
      <div class="min-w-0">
        <h2>
          <a class="link" href="/admin/devices/commands/{one.id}"
            ><code class="font-normal break-all">{one.name}</code></a
          >
        </h2>
        <p class="text-[13px]/5 text-muted">
          {one.description || $_t("No description")}
        </p>
        <p class="mt-1.5 flex flex-wrap gap-x-[18px] gap-y-1 text-sm text-muted">
          <span
            >{one.type === DeviceConfigActionType.VARIABLE
              ? $_t("Variable")
              : $_t("Function")}</span
          >
          <span
            >{one.profile
              ? ($DeviceProfileStore.find(({ id }) => id === one.profile)
                  ?.name ?? $_t("A profile that was deleted"))
              : $_t("Every device")}</span
          >
          {#if one.repeat}<span>{$_t("Safe to repeat")}</span>{/if}
          {#if one.confirm}<span>{$_t("Asks first")}</span>{/if}
          {#if !one.listed}
            <span>{$_t("Used by other pages")}</span>
          {:else if one.agents === "never" || one.input.secret}
            <span>{$_t("Not for agents")}</span>
          {:else if one.agents === "safe" && one.type === DeviceConfigActionType.FUNCTION}
            <span>{$_t("Safe for agents")}</span>
          {/if}
        </p>
      </div>
      <Button href="/admin/devices/commands/{one.id}"
        >{$_t("Configure")}<span class="sr-only">&nbsp;{one.name}</span></Button
      >
    </li>
  {/snippet}
</RecordList>
