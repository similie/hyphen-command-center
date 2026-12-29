<script lang="ts">
  /** How far something is, in words and as a bar. */
  let { label, percent }: { label: string; percent?: number } = $props();
  const id = $props.id();
</script>

<div class="grid gap-2">
  <p class="flex justify-between gap-4" role="status">
    <span {id}>{label}</span>
    {#if percent !== undefined}<span class="tabular-nums">{percent}%</span>{/if}
  </p>
  <div
    role="progressbar"
    aria-labelledby={id}
    aria-valuemin="0"
    aria-valuemax="100"
    aria-valuenow={percent}
    class="h-2 overflow-hidden rounded-full bg-hairline"
  >
    <div
      class="h-full rounded-full bg-on transition-[width] {percent === undefined
        ? 'w-1/3 animate-pulse'
        : ''}"
      style:width={percent === undefined ? undefined : `${percent}%`}
    ></div>
  </div>
</div>
