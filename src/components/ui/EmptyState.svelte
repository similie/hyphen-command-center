<script lang="ts">
  import type { Snippet } from "svelte";
  let {
    title,
    text,
    actions,
  }: { title: string; text: string; actions?: Snippet } = $props();
</script>

<div class="grid justify-items-start gap-2 px-5 py-10">
  <h2>{title}</h2>
  <p class="max-w-[56ch] text-muted">{text}</p>
  {#if actions}<div class="mt-3 flex flex-wrap gap-2.5">
      {@render actions()}
    </div>{/if}
</div>
