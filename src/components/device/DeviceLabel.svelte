<script lang="ts">
  import { Button, Dialog, Switch } from "$components/ui";
  import { _t, siteConfig, type IDevice } from "$lib";
  import QrCode from "@castlenine/svelte-qrcode";
  /** A code to stick on the device. Scanning it opens its page. */
  let {
    open = $bindable(false),
    device,
    profile = "",
  }: { open?: boolean; device: IDevice; profile?: string } = $props();
  let named = $state(true);
  let label = $state<HTMLElement>();
  const address = $derived(
    `${$siteConfig.applicationURL}/devices/${device.id}`,
  );

  const print = () => {
    const page = window.open("", "_blank", "width=600,height=600");
    if (!page || !label) return;
    const style = page.document.createElement("style");
    style.textContent = `@page { margin: 2mm } body { margin: 0; min-height: 100vh; display: grid; place-content: center; justify-items: center; text-align: center; font: 10pt/1.3 Helvetica, Arial, sans-serif } p { margin: 0 }`;
    page.document.title = device.identity;
    page.document.head.append(style);
    page.document.body.append(page.document.importNode(label, true));
    setTimeout(() => {
      page.print();
      page.close();
    }, 200);
  };
</script>

<Dialog bind:open title={$_t("Label for this device")}>
  <div class="grid gap-5">
    <div class="grid justify-center rounded-lg bg-white p-4 text-center text-black">
      <div bind:this={label} class="grid justify-items-center gap-1 text-sm">
        <QrCode data={address} size={200} />
        {#if named}
          <p>{device.name}</p>
          <p>{device.identity}</p>
          {#if profile}<p>{profile}</p>{/if}
        {/if}
      </div>
    </div>
    <p class="text-muted">
      {$_t("Scanning it opens this page:")}
      <span class="break-all">{address}</span>
    </p>
    <Switch label={$_t("Print the name and identity too")} bind:checked={named} />
  </div>
  {#snippet footer()}
    <Button onclick={() => (open = false)}>{$_t("Close")}</Button>
    <Button kind="main" onclick={print}>{$_t("Print")}</Button>
  {/snippet}
</Dialog>
