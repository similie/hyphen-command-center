<script lang="ts">
  import type { Snippet } from "svelte";
  /** One of the sign-in screens: a heading, a line about it, and the form. */
  let {
    title,
    lead,
    children,
  }: { title: string; lead?: Snippet; children: Snippet } = $props();
</script>

<svelte:head><title>{title} · Hyphen</title></svelte:head>

<div>
  <h1 class="text-[34px]/[1.1]!">{title}</h1>
  {#if lead}<p class="mt-2.5 text-muted">{@render lead()}</p>{/if}
</div>
{@render children()}
