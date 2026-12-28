<script lang="ts">
  import { _t, siteUser, UserRoles } from "$lib";
  import { GIVEN_ROLES, ROLE_ABOUT, ROLE_NAMES } from "$lib/roles";
  /** Which role someone gets. Only an admin sees Admin. */
  let {
    value = $bindable(),
    disabled = false,
  }: { value: UserRoles; disabled?: boolean } = $props();
  const id = $props.id();
  const roles = $derived(
    GIVEN_ROLES.filter(
      (role) => role < UserRoles.ADMIN || $siteUser?.role === UserRoles.ADMIN,
    ),
  );
</script>

<fieldset class="grid min-w-0 gap-2" {disabled}>
  <legend class="mb-1.5 text-[13px]/[18px] text-muted">{$_t("Role")}</legend>
  {#each roles as role (role)}
    <label
      class="flex cursor-pointer items-start gap-3 rounded-lg border border-hairline px-3 py-2.5 hover:border-border-strong has-checked:border-ink has-checked:bg-tint has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
    >
      <input
        type="radio"
        name={id}
        value={role}
        bind:group={value}
        class="mt-0.5 size-4 flex-none border-border-strong bg-surface text-on"
      />
      <span class="text-[13px]/5">
        <span class="block font-medium">{$_t(ROLE_NAMES[role])}</span>
        <span class="block text-muted">{$_t(ROLE_ABOUT[role])}</span>
      </span>
    </label>
  {/each}
</fieldset>
