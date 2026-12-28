<script lang="ts">
  import type { Snippet } from "svelte";
  /** The one two-column layout. Below 900 the side column goes underneath. */
  let { main, side }: { main: Snippet; side: Snippet } = $props();
</script>

<div
  class="grid items-start gap-5 min-[900px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"
>
  <div class="grid min-w-0 gap-5">{@render main()}</div>
  <div class="grid min-w-0 gap-5">{@render side()}</div>
</div>
