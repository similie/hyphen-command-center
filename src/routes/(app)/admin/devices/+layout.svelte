<script lang="ts">
  import { page } from "$app/state";
  import { DeviceCreateElements } from "$components";
  import { Button, Drawer } from "$components/ui";
  import { Page } from "$layouts";
  import { _t, siteUser, UserRoles } from "$lib";
  import { currentLink } from "$lib/navigation";
  import type { Snippet } from "svelte";
  let { children } = $props<{ children: Snippet }>();

  type About = { title: string; lead: string; create: string; role: UserRoles };
  const first: About = {
  title: "Profiles",
  lead: "The hardware and firmware of a kind of device.",
  create: "Create a profile",
  role: UserRoles.USER_MANAGER,
  };
  const others: Record<string, About> = {
    "/admin/devices/firmware": {
      title: "Firmware repositories",
      lead: "The git repositories your firmware is built from.",
      create: "Add a repository",
      role: UserRoles.ADMIN,
    },
    "/admin/devices/sensors": {
      title: "Sensors",
      lead: "The sensors you can add to a device.",
      create: "Create a sensor",
      role: UserRoles.USER_MANAGER,
    },
  };
  const about = $derived(others[page.url.pathname] ?? first);
  const tabs = $derived(
    currentLink(page.url.pathname)?.tabs?.map((tab) => ({
      ...tab,
      label: $_t(tab.label),
    })),
  );
  const canCreate = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= about.role,
  );
  let creating = $state(false);
</script>

<Page title={$_t(about.title)} {tabs}>
  {#snippet lead()}{$_t(about.lead)}{/snippet}
  {#snippet actions()}
    {#if canCreate}
      <Button kind="main" onclick={() => (creating = true)}
        >{$_t(about.create)}</Button
      >
    {/if}
  {/snippet}
  {@render children()}
</Page>

<Drawer bind:open={creating} wide title={$_t(about.create)}>
  <DeviceCreateElements />
</Drawer>
