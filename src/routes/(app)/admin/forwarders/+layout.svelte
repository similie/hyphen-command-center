<script lang="ts">
  import { page } from "$app/state";
  import { ForwardCreateElements } from "$components";
  import { Button, Drawer } from "$components/ui";
  import { Page } from "$layouts";
  import { _t, siteUser, UserRoles } from "$lib";
  import { currentLink } from "$lib/navigation";
  import type { Snippet } from "svelte";
  let { children } = $props<{ children: Snippet }>();

  type About = { title: string; lead: string; create: string; role: UserRoles };
  const first: About = {
  title: "Forwarders",
  lead: "Where device data is sent besides Hyphen.",
  create: "Create a forwarder",
  role: UserRoles.USER_MANAGER,
  };
  const others: Record<string, About> = {
    "/admin/forwarders/templates": {
      title: "Templates",
      lead: "A starting point for forwarders you set up often.",
      create: "Create a template",
      role: UserRoles.USER_MANAGER,
    },
    "/admin/forwarders/forwardmaps": {
      title: "Forward maps",
      lead: "How the values of a device are named in another system.",
      create: "Create a forward map",
      role: UserRoles.USER_MANAGER,
    },
    "/admin/forwarders/decoders": {
      title: "Decoders",
      lead: "How a message from a device becomes values.",
      create: "Create a decoder",
      role: UserRoles.ADMIN,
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
  <ForwardCreateElements />
</Drawer>
