<script lang="ts">
  import type { Snippet } from "svelte";
  let {
    title = "",
    aside,
    flush = false,
    class: className = "",
    children,
  }: {
    title?: string;
    aside?: Snippet;
    /** No padding, for a table or a list that reaches the edges. */
    flush?: boolean;
    class?: string;
    children: Snippet;
  } = $props();
  const id = $props.id();
</script>

<section
  class="min-w-0 rounded-xl border border-hairline bg-raised {className}"
  aria-labelledby={title ? id : undefined}
>
  {#if title || aside}
    <div
      class="flex min-h-10 items-center justify-between gap-2 border-b border-hairline px-3.5 py-1"
    >
      <h2 {id} class="!text-sm !font-medium !tracking-normal">{title}</h2>
      {@render aside?.()}
    </div>
  {/if}
  <div class={flush ? "" : "p-3.5"}>{@render children()}</div>
</section>
