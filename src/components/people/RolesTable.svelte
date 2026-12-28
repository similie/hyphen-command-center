<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Button, DataTable, Panel } from "$components/ui";
  import { _t, startViewing, UserRoles } from "$lib";
  import { GIVEN_ROLES, MAY, ROLE_NAMES } from "$lib/roles";
  /** What each role can do, and a way to look at Hyphen as one of them. */
  const view = (role: UserRoles) => {
    startViewing(page.data.session!.user, role);
    goto("/");
  };
</script>

<Panel title={$_t("What each role can do")} flush>
  <DataTable
    caption={$_t("What each role can do")}
    columns={["", ...GIVEN_ROLES.map((role) => $_t(ROLE_NAMES[role]))]}
  >
    {#each MAY as { what, from } (what)}
      <tr>
        <td role="rowheader" class="max-[700px]:pl-3.5! max-[700px]:font-medium">{$_t(what)}</td>
        {#each GIVEN_ROLES as role (role)}
          <td data-label={$_t(ROLE_NAMES[role])}>
            {#if role >= from}<span class="font-medium">{$_t("Yes")}</span>
            {:else}<span class="text-muted">{$_t("No")}</span>{/if}
          </td>
        {/each}
      </tr>
    {/each}
  </DataTable>
  <div
    class="flex flex-wrap items-center gap-2.5 border-t border-hairline px-3.5 py-3"
  >
    <p class="mr-auto text-[13px]/5 text-muted">
      {$_t("See what they see. It changes what you see, not what you may do.")}
    </p>
    <Button onclick={() => view(UserRoles.USER)}>{$_t("As a visitor")}</Button>
    <Button onclick={() => view(UserRoles.MANAGER)}>{$_t("As a manager")}</Button>
  </div>
</Panel>
