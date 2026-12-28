<script lang="ts">
  import { CreateNewDevice, DevicesTable } from "$components";
  import { Button, Drawer } from "$components/ui";
  import { Page } from "$layouts";
  import { _t, siteUser, UserRoles } from "$lib";

  let creating = $state(false);
  let count = $state<number>();
  const editable = $derived(
    !!$siteUser && $siteUser.role >= UserRoles.MANAGER,
  );
</script>

<Page title={$_t("Devices")}>
  {#snippet lead()}
    {#if count === undefined}
      {$_t("Every logger, station and gauge you connect.")}
    {:else}
      {$_t("{count, plural, one {# device} other {# devices}}", {
        values: { count },
      })}
    {/if}
  {/snippet}
  {#snippet actions()}
    {#if editable}
      <Button kind="main" onclick={() => (creating = true)}
        >{$_t("Create a device")}</Button
      >
    {/if}
  {/snippet}
  <DevicesTable {editable} bind:count oncreate={() => (creating = true)} />
</Page>

<Drawer bind:open={creating} wide title={$_t("Create a device")}>
  <CreateNewDevice />
</Drawer>
