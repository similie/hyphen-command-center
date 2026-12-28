<script lang="ts">
  import type { ComponentProps } from "svelte";
  import Dialog from "./Dialog.svelte";
  /** A dialog from the right edge, for forms. */
  let {
    open = $bindable(false),
    ...rest
  }: Omit<ComponentProps<typeof Dialog>, "side"> = $props();
</script>

<Dialog bind:open side keep {...rest} />
