<script lang="ts" generics="D extends { record?: unknown }">
  import { Button, EmptyState, Panel } from "$components/ui";
  import { Page } from "$layouts";
  import { _t } from "$lib";
  import type { Snippet } from "svelte";
  import Loaded from "./Loaded.svelte";
  /** Reads one record for its editor. The address ends in "new" for a new one. */
  let {
    id,
    load,
    back,
    editor,
  }: {
    id: string;
    load: (id: string) => Promise<D>;
    back: { href: string; label: string };
    editor: Snippet<[D, () => Promise<void>]>;
  } = $props();
  const read = async () => ({ found: await load(id), version: Date.now() });
</script>

{#key id}
  <Loaded load={read} live={false}>
    {#snippet children({ found, version }, again)}
      {#if !found.record && id !== "new"}
        <Page title={$_t("This isn't here")} {back}>
          <Panel>
            <EmptyState
              title={$_t("It was deleted, or the address is wrong")}
              text={$_t("Your devices are not affected.")}
            >
              {#snippet actions()}
                <Button href={back.href}>{$_t("Show all")}</Button>
              {/snippet}
            </EmptyState>
          </Panel>
        </Page>
      {:else}
        {#key version}{@render editor(found, again)}{/key}
      {/if}
    {/snippet}
  </Loaded>
{/key}
