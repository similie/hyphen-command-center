<script lang="ts">
  import { Status } from "$components/ui";
  import { _t, clock, type IDeviceConfig } from "$lib";
  import { stageOf } from "$lib/commands";
  import { openDevice } from "$lib/open-device.svelte";
  import { searchOf } from "$lib/position";
  import { onMount } from "svelte";
  import CommandStatus from "./CommandStatus.svelte";
  /** How far a device got with finding its place. It says so in its heartbeats. */
  let { command, when = false }: { command: IDeviceConfig; when?: boolean } = $props();
  const open = openDevice();
  const search = $derived(
    searchOf(
      { stage: stageOf(command, $clock), sentAt: command.sentAt },
      open.heartbeat,
      $clock,
    ),
  );
  onMount(() => {
    if (open.heartbeat) return;
    open.loadHeartbeat().catch((error) =>
      console.error("Error reading the heartbeat:", error),
    );
  });
</script>

{#if search === "looking"}
  <Status wrap kind="new"
    >{$_t("The device looks for satellites. That takes up to 3 minutes.")}</Status
  >
{:else if search === "found"}
  <Status wrap kind="online">{$_t("The device found its place.")}</Status>
{:else if search === "nothing"}
  <Status wrap kind="attention"
    >{$_t("The device heard too few satellites. It needs a GPS antenna with a view of the sky.")}</Status
  >
{:else if search === "silent"}
  <Status wrap kind="attention"
    >{$_t("The device has not said where it is. Try again in a moment.")}</Status
  >
{:else}
  <CommandStatus {command} {when} />
{/if}
