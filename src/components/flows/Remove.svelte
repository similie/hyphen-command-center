<script lang="ts">
  import { CloseOutline } from "flowbite-svelte-icons";
  /** The button at the end of a row. */
  let { label, onclick }: { label: string; onclick: () => void } = $props();
</script>

<button
  type="button"
  class="grid size-11 flex-none place-items-center rounded-lg text-muted hover:bg-tint hover:text-ink"
  aria-label={label}
  title={label}
  {onclick}><CloseOutline class="size-4" aria-hidden="true" /></button
>
