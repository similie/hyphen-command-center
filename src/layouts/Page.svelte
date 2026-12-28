<script lang="ts">
  import type { ComponentProps, Snippet } from "svelte";
  import { PageHead } from "$components/ui";
  /** Every working page: a heading, then its content, never wider than 1360. */
  let {
    children,
    ...head
  }: ComponentProps<typeof PageHead> & { children: Snippet } = $props();
</script>

<svelte:head><title>{head.title} · Hyphen</title></svelte:head>

<div
  class="mx-auto grid w-full max-w-[1360px] flex-1 content-start gap-5 px-[max(20px,2vw)] pt-8 pb-14"
>
  <PageHead {...head} />
  <div class="min-w-0">{@render children()}</div>
</div>
