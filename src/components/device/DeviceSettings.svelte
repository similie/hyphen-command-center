<script lang="ts">
  import { Button, Panel } from "$components/ui";
  import { _t, DeviceConfigActionType } from "$lib";
  import { CHANGE_SETTINGS } from "$lib/commands";
  import { onBoard } from "$lib/firmware";
  import { openDevice } from "$lib/open-device.svelte";
  import { TrySettings } from "$lib/try-settings.svelte";
  import { onMount } from "svelte";
  import ChangeSettings from "./ChangeSettings.svelte";
  import SettingsState from "./SettingsState.svelte";
  /** Settings that a device keeps beside its firmware. They change without new firmware. */
  const open = openDevice();
  let changing = $state(false);
  let settings = $state.raw<TrySettings>();
  onMount(() => {
    if (!open.heartbeat)
      open
        .loadHeartbeat()
        .catch((error) => console.error("Error reading the heartbeat:", error));
  });
  const on = $derived(onBoard(open.heartbeat?.sys));
  const last = $derived(
    open.commands.find(
      ({ actionType, actionName }) =>
        actionType === DeviceConfigActionType.FUNCTION &&
        actionName === CHANGE_SETTINGS,
    ),
  );
  const change = () => {
    settings = new TrySettings(open.device, open.profile!);
    changing = true;
  };
</script>

{#if open.profile && open.heartbeat && (on.own || open.profile.firmware)}
  <Panel title={$_t("Settings of the device")}>
    <div class="grid gap-4">
      {#if on.own}
        <p class="text-muted">
          {$_t("Such as its WiFi or the APN of its SIM card. They change over the air, without new firmware.")}
        </p>
        {#if last}<SettingsState command={last} />{/if}
        <div>
          <Button onclick={change}>{$_t("Change settings")}</Button>
        </div>
      {:else}
        <p class="text-muted">
          {$_t("This device still has its settings inside its firmware, so they only change with a new build. After one with HyphenOS 0.2.0 or later, they can change here.")}
        </p>
      {/if}
    </div>
  </Panel>
{/if}
{#if settings}<ChangeSettings {settings} bind:open={changing} />{/if}
