<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button } from "$components/ui";
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import { _t, clock, DeviceModel, type IDevice, type IDeviceProblem } from "$lib";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  import DeviceStatus from "./DeviceStatus.svelte";

  let {
    device,
    problems,
    onRemove,
    editable = true,
  }: {
    device: IDevice;
    problems: IDeviceProblem[];
    editable?: boolean;
    onRemove: (device: IDevice) => void;
  } = $props();
  let asking = $state(false);
  let removing = $state(false);

  const remove = async () => {
    removing = true;
    try {
      await new DeviceModel().destroy({ id: device.id });
      Toast.success("Device removed successfully");
      onRemove(device);
    } catch (error) {
      console.error("Error removing device:", error);
      Toast.error("Error removing device");
    } finally {
      removing = false;
    }
  };
</script>

<tr class="hover:bg-tint/50">
  <td data-label={$_t("Name")}>
    <a
      href="/devices/{device.id}"
      class="font-medium underline decoration-border-strong underline-offset-4 hover:decoration-ink"
      >{device.name}</a
    >
  </td>
  <td data-label={$_t("Status")}><DeviceStatus {device} {problems} /></td>
  <td data-label={$_t("Identity")}>
    <code class="text-muted">{device.identity}</code>
  </td>
  <td data-label={$_t("Last heard")}>
    {#if device.lastTouched}
      <time datetime={new Date(device.lastTouched).toISOString()}
        >{ago(device.lastTouched, $clock, $locale ?? undefined)}</time
      >
    {:else}
      <span class="text-muted">{$_t("Never")}</span>
    {/if}
  </td>
  {#if editable}
    <td data-label="" class="min-[701px]:text-right">
      <Button kind="text" busy={removing} onclick={() => (asking = true)}>
        {$_t("Remove")}<span class="sr-only">&nbsp;{device.name}</span>
      </Button>
      <DestroyModelModal
        bind:open={asking}
        onDestroy={remove}
        title={$_t("Remove {name}?", { values: { name: device.name } })}
        body={$_t("Are you sure you want to remove this device?")}
        btnText="Remove device"
      />
    </td>
  {/if}
</tr>
