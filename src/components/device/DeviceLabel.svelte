<script lang="ts">
  import { Switch } from "$components/ui";
  import { _t, siteConfig, type IDevice } from "$lib";
  import CodeDialog from "./CodeDialog.svelte";
  /** A code to stick on the device. Scanning it opens its page. */
  let {
    open = $bindable(false),
    device,
    profile = "",
  }: { open?: boolean; device: IDevice; profile?: string } = $props();
  let named = $state(true);
</script>

<CodeDialog
  bind:open
  title={$_t("Label for this device")}
  about={$_t("Scanning it opens this page:")}
  address="{$siteConfig.applicationURL}/devices/{device.id}"
  name={device.identity}
>
  {#snippet lines()}
    {#if named}
      <p>{device.name}</p>
      <p>{device.identity}</p>
      {#if profile}<p>{profile}</p>{/if}
    {/if}
  {/snippet}
  {#snippet options()}
    <Switch label={$_t("Print the name and identity too")} bind:checked={named} />
  {/snippet}
</CodeDialog>
