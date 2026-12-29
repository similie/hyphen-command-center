<script lang="ts">
  import { page } from "$app/state";
  import type { Snippet } from "svelte";
  import Tabs from "./Tabs.svelte";
  let {
    title,
    back,
    lead,
    tabs = [],
    actions,
  }: {
    title: string;
    /** The page this one belongs to, such as Devices for one device. */
    back?: { href: string; label: string };
    lead?: Snippet;
    tabs?: { href: string; label: string }[];
    actions?: Snippet;
  } = $props();
</script>

<div class="grid gap-5">
  <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
    <div class="min-w-0">
      {#if back}
        <a
          href={back.href}
          class="mb-1 inline-flex min-h-6 items-center text-[13px]/5 underline decoration-border-strong underline-offset-4 hover:decoration-ink"
          >{back.label}</a
        >
      {/if}
      <h1>{title}</h1>
      {#if lead}<div class="mt-2 max-w-[62ch] text-muted">
          {@render lead()}
        </div>{/if}
    </div>
    {#if actions}<div class="flex flex-wrap items-center gap-2.5">
        {@render actions()}
      </div>{/if}
  </div>
  {#if tabs.length > 1}
    <Tabs {tabs} label={title} current={page.url.pathname} />
  {/if}
</div>
