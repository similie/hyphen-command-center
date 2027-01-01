<script lang="ts">
  import { LINE_COLOURS } from "$lib/history";
  /** The colour of a line, beside its name. */
  let { colour = 0 }: { colour?: number } = $props();
</script>

<svg viewBox="0 0 18 4" class="h-1 w-[18px] flex-none" aria-hidden="true">
  <path
    d="M1 2h16"
    fill="none"
    stroke="var(--color-line-{(colour % LINE_COLOURS) + 1})"
    stroke-width="3"
    stroke-linecap={colour < LINE_COLOURS ? "round" : "butt"}
    stroke-dasharray={colour < LINE_COLOURS ? undefined : "4 2"}
  />
</svg>
