<script lang="ts">
  import type { Snippet } from "svelte";
  /** What happened, whether the devices are fine, and what to do next. */
  let {
    kind = "note",
    title,
    children,
    actions,
  }: {
    kind?: "note" | "warning" | "problem";
    title: string;
    children?: Snippet;
    actions?: Snippet;
  } = $props();
  const edge = $derived(
    { note: "border-l-on", warning: "border-l-warn", problem: "border-l-offline" }[
      kind
    ],
  );
</script>

<div
  role={kind === "problem" ? "alert" : "status"}
  class="grid gap-2 rounded-lg border border-l-2 border-hairline bg-raised px-4 py-3.5 {edge}"
>
  <p class="font-medium">{title}</p>
  {#if children}<div class="text-sm/[22px] text-muted">
      {@render children()}
    </div>{/if}
  {#if actions}<div class="mt-1 flex flex-wrap gap-2.5">
      {@render actions()}
    </div>{/if}
</div>
