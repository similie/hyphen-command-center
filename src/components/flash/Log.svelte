<script lang="ts">
  import { tick } from "svelte";
  /** What a build or a device prints. Always as text, never as a part of the page. */
  let { label, text }: { label: string; text: string } = $props();
  let box = $state<HTMLElement>();
  // It follows the newest line until somebody scrolls up to read.
  let following = true;
  $effect(() => {
    void text;
    if (following) tick().then(() => box?.scrollTo({ top: box.scrollHeight }));
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<pre
  bind:this={box}
  tabindex="0"
  role="log"
  aria-live="off"
  aria-label={label}
  class="h-72 overflow-y-auto rounded-lg border border-hairline bg-ground p-3.5 text-xs/5 break-words whitespace-pre-wrap"
  onscroll={() => {
    if (box)
      following = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  }}>{text}</pre>
