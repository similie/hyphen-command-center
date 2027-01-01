<script lang="ts">
  import { Button, Dialog } from "$components/ui";
  import { _t } from "$lib";
  import QrCode from "@castlenine/svelte-qrcode";
  import type { Snippet } from "svelte";
  /** A code to print. Scanning it opens an address. */
  let {
    open = $bindable(false),
    title,
    about,
    address,
    name,
    lines,
    options,
  }: {
    open?: boolean;
    title: string;
    /** In front of the address. */
    about: string;
    address: string;
    /** Of the printed page. */
    name: string;
    /** Printed under the code. */
    lines?: Snippet;
    options?: Snippet;
  } = $props();
  let label = $state<HTMLElement>();

  const print = () => {
    const page = window.open("", "_blank", "width=600,height=600");
    if (!page || !label) return;
    const style = page.document.createElement("style");
    style.textContent = `@page { margin: 2mm } body { margin: 0; min-height: 100vh; display: grid; place-content: center; justify-items: center; text-align: center; font: 10pt/1.3 Helvetica, Arial, sans-serif } p { margin: 0 }`;
    page.document.title = name;
    page.document.head.append(style);
    page.document.body.append(page.document.importNode(label, true));
    setTimeout(() => {
      page.print();
      page.close();
    }, 200);
  };
</script>

<Dialog bind:open {title}>
  <div class="grid gap-5">
    <div class="grid justify-center rounded-lg bg-white p-4 text-center text-black">
      <div bind:this={label} class="grid justify-items-center gap-1 text-sm">
        <QrCode data={address} size={200} />
        {@render lines?.()}
      </div>
    </div>
    <p class="text-muted">
      {about}
      <span class="break-all">{address}</span>
    </p>
    {@render options?.()}
  </div>
  {#snippet footer()}
    <Button onclick={() => (open = false)}>{$_t("Close")}</Button>
    <Button kind="main" onclick={print}>{$_t("Print")}</Button>
  {/snippet}
</Dialog>
