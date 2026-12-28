<script lang="ts">
  import type { Snippet } from "svelte";
  let {
    children,
    class: className = "",
    innerClass = "",
  } = $props<{ class?: string; children: Snippet; innerClass?: string }>();
</script>

<div class="w-full min-w-0 {className} {innerClass}">
  {@render children()}
</div>
