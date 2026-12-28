<script lang="ts">
  /** A state always has words too, never colour alone. */
  let {
    kind,
    wrap = false,
    children,
  }: {
    kind: "online" | "offline" | "attention" | "new";
    /** For a whole sentence. */
    wrap?: boolean;
    children: import("svelte").Snippet;
  } = $props();
  const looks = {
    online: ["bg-on", "text-ink"],
    offline: ["bg-offline", "text-offline"],
    attention: ["bg-warn", "text-warn"],
    new: ["border border-border-strong", "text-muted"],
  };
</script>

<span
  class="inline-flex gap-2 {wrap
    ? 'items-baseline'
    : 'items-center whitespace-nowrap'} {looks[kind][1]}"
>
  <span aria-hidden="true" class="size-2 flex-none rounded-full {looks[kind][0]}"
  ></span>
  <span>{@render children()}</span>
</span>
