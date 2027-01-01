<script lang="ts">
  import { LINE_COLOURS } from "$lib/history";
  /** How a line or a bar looks, beside its name. */
  let { colour = 0, bar = false }: { colour?: number; bar?: boolean } = $props();
  const ink = $derived(`var(--color-line-${(colour % LINE_COLOURS) + 1})`);
  const again = $derived(colour >= LINE_COLOURS);
</script>

<svg viewBox="0 0 18 12" class="h-3 w-[18px] flex-none" aria-hidden="true">
  {#if bar}
    <rect x="4" y="1" width="10" height="10" rx="2" stroke={ink} stroke-width="1.5" fill={ink} fill-opacity={again ? 0.2 : 1} />
  {:else}
    <path
      d="M1 6h16"
      fill="none"
      stroke={ink}
      stroke-width="3"
      stroke-linecap={again ? "butt" : "round"}
      stroke-dasharray={again ? "4 2" : undefined}
    />
  {/if}
</svg>
