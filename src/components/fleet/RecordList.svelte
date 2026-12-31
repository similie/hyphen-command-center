<script lang="ts" generics="D extends { records: { id?: unknown }[] }">
  import { page } from "$app/state";
  import { Button, EmptyState, Panel } from "$components/ui";
  import { Page } from "$layouts";
  import { _t, siteUser, UserRoles } from "$lib";
  import { tabsFor } from "$lib/navigation";
  import type { Snippet } from "svelte";
  import Loaded from "./Loaded.svelte";
  /** A page with one list, and a button to add to it. */
  let {
    title,
    lead,
    create,
    role = UserRoles.USER_MANAGER,
    load,
    empty,
    row,
    actions: others,
    above,
    below,
  }: {
    title: string;
    lead: string;
    create: { label: string; href?: string; onclick?: () => void };
    /** Who can add to it. */
    role?: UserRoles;
    load: () => Promise<D>;
    empty: { title: string; text: string };
    row: Snippet<[D["records"][number], D, () => Promise<void>]>;
    /** Buttons before the one that adds. */
    actions?: Snippet;
    above?: Snippet<[D, () => Promise<void>]>;
    below?: Snippet<[D, () => Promise<void>]>;
  } = $props();

  const editable = $derived(($siteUser?.role ?? UserRoles.BLOCKED) >= role);
  const tabs = $derived(
    tabsFor(page.url.pathname, $siteUser?.role).map((tab) => ({
      ...tab,
      label: $_t(tab.label),
    })),
  );
</script>

<Page {title} {tabs}>
  {#snippet lead()}{lead}{/snippet}
  {#snippet actions()}
    {@render others?.()}
    {#if editable}
      <Button kind="main" href={create.href} onclick={create.onclick}
        >{create.label}</Button
      >
    {/if}
  {/snippet}
  <Loaded {load}>
    {#snippet children(data, again)}
      <div class="grid gap-5">
        {@render above?.(data, again)}
        <Panel flush>
          {#if data.records.length}
            <ul class="divide-y divide-hairline">
              {#each data.records as record (record.id)}
                {@render row(record, data, again)}
              {/each}
            </ul>
          {:else}
            <EmptyState title={empty.title} text={empty.text}>
              {#snippet actions()}
                {#if editable}
                  <Button href={create.href} onclick={create.onclick}
                    >{create.label}</Button
                  >
                {/if}
              {/snippet}
            </EmptyState>
          {/if}
        </Panel>
        {@render below?.(data, again)}
      </div>
    {/snippet}
  </Loaded>
</Page>
