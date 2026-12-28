<script lang="ts">
  import type { Snippet } from "svelte";
  /** The one two-column layout. Below 900 the side column goes underneath. */
  let {
    main,
    side,
    follow = false,
  }: {
    main: Snippet;
    side: Snippet;
    /** Keeps the side column in view next to a long list. */
    follow?: boolean;
  } = $props();
</script>

<div
  class="grid items-start gap-5 min-[900px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"
>
  <div class="grid min-w-0 gap-5">{@render main()}</div>
  <div
    data-scroll={follow ? "" : undefined}
    class="grid min-w-0 gap-5 {follow
      ? 'min-[900px]:sticky min-[900px]:top-[118px] min-[900px]:max-h-[calc(100dvh-138px)] min-[900px]:overflow-y-auto xl:top-[78px] xl:max-h-[calc(100dvh-98px)]'
      : ''}"
  >
    {@render side()}
  </div>
</div>
