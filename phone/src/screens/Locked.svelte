<script lang="ts">
  import { onMount } from "svelte";
  import { _t } from "$lib/i18n";
  import type { Lock } from "../lock.svelte";
  import { Button } from "../ui";
  /** Over everything else. What goes on behind it, such as a visit, goes on. */
  let { lock }: { lock: Lock } = $props();
  let cover = $state<HTMLDialogElement>();

  const show = () => {
    if (cover?.isConnected && !cover.open) cover.showModal();
  };
  onMount(() => {
    show();
    void lock.open();
  });
</script>

<!-- The back button of a phone closes a dialog. This one comes back. -->
<dialog
  bind:this={cover}
  aria-label={$_t("Locked")}
  class="m-0 h-dvh max-h-none w-screen max-w-none bg-ground p-0 text-ink"
  oncancel={(event) => event.preventDefault()}
  onclose={show}
>
  <div class="mx-auto grid h-full max-w-[420px] content-center gap-5 px-6 text-center">
    <p class="text-2xl font-medium">Hyphen <span class="text-muted">{$_t("Field")}</span></p>
    <p class="text-muted">{$_t("Show that this is your phone.")}</p>
    <Button kind="main" class="big" busy={lock.asking} onclick={lock.open}>{$_t("Open")}</Button>
  </div>
</dialog>
