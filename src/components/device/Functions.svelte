<script lang="ts">
  import { Button, Panel } from "$components/ui";
  import {
    _t,
    clock,
    DeviceConfigActionType,
    DeviceModel,
    siteUser,
    UserRoles,
  } from "$lib";
  import { openDevice } from "$lib/open-device.svelte";
  import FunctionRow from "./FunctionRow.svelte";
  /** What this device registered that it can do. */
  const open = openDevice();
  const names = $derived([...new Set(open.registration?.functions)]);
  const isListed = (name: string) =>
    open.descriptionOf(DeviceConfigActionType.FUNCTION, name)?.listed !== false;
  const listed = $derived(names.filter(isListed));
  const elsewhere = $derived(names.filter((name) => !isListed(name)));
  const online = $derived.by(() => {
    $clock;
    return DeviceModel.isOnline(
      open.device.lastTouched,
      open.profile?.offline || undefined,
    );
  });
  const describes = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.USER_MANAGER,
  );
</script>

<Panel title={$_t("Functions")} flush>
  {#snippet aside()}
    {#if describes && names.length}
      <Button kind="text" href="/admin/devices/commands"
        >{$_t("Descriptions")}</Button
      >
    {/if}
  {/snippet}
  {#if listed.length}
    {#if !online}
      <p class="border-b border-hairline px-3.5 py-3 text-[13px]/5 text-warn">
        {$_t(
          "The device is offline. What you call now is sent after its next message.",
        )}
      </p>
    {/if}
    <ul class="divide-y divide-hairline">
      {#each listed as name (name)}<FunctionRow {name} {describes} />{/each}
    </ul>
  {:else}
    <p class="px-3.5 py-4 text-muted">
      {open.registration
        ? $_t("This device registered without functions.")
        : $_t("Functions appear once the device has registered.")}
    </p>
  {/if}
  {#if elsewhere.length}
    <details class="border-t border-hairline px-3.5 py-3">
      <summary class="cursor-pointer text-sm font-medium"
        >{$_t("Used by other pages")}</summary
      >
      <ul class="mt-2 grid gap-2">
        {#each elsewhere as name (name)}
          <li class="text-[13px]/5 text-muted">
            <code class="text-ink">{name}</code>
            {open.descriptionOf(DeviceConfigActionType.FUNCTION, name)
              ?.description}
          </li>
        {/each}
      </ul>
    </details>
  {/if}
</Panel>
