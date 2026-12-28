<script lang="ts">
  import { Choices } from "$components/ui";
  import { _t, siteUser, UserRoles } from "$lib";
  import { GIVEN_ROLES, ROLE_ABOUT, ROLE_NAMES } from "$lib/roles";
  /** Which role someone gets. Only an admin sees Admin. */
  let {
    value = $bindable(),
    disabled = false,
  }: { value: UserRoles; disabled?: boolean } = $props();
  const choices = $derived(
    GIVEN_ROLES.filter(
      (role) => role < UserRoles.ADMIN || $siteUser?.role === UserRoles.ADMIN,
    ).map((role) => ({
      value: role as UserRoles,
      label: $_t(ROLE_NAMES[role]),
      about: $_t(ROLE_ABOUT[role]),
    })),
  );
</script>

<Choices legend={$_t("Role")} {choices} bind:value {disabled} />
