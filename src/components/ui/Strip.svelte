<script lang="ts">
  import type { Snippet } from "svelte";
  /** The strip under the header, for something that is true of the whole app. */
  let {
    warning = false,
    children,
    actions,
  }: { warning?: boolean; children: Snippet; actions?: Snippet } = $props();
</script>

<div
  role="status"
  class="flex flex-wrap items-center gap-x-4 gap-y-3 border-b bg-tint px-5 py-2.5 {warning
    ? 'border-warn'
    : 'border-hairline'}"
>
  <p class="flex-[1_1_320px]">{@render children()}</p>
  {@render actions?.()}
</div>
