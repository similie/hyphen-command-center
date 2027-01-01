<script lang="ts">
  import { Button, Status } from "$components/ui";
  import { _t, clock, t, type IDeviceConfig } from "$lib";
  import { stageOf } from "$lib/commands";
  import { whyNot } from "$lib/editing.svelte";
  import { trialOf } from "$lib/firmware";
  import { openDevice } from "$lib/open-device.svelte";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  import CommandStatus from "./CommandStatus.svelte";
  /** How it went with the last new settings. The device says it in every heartbeat. */
  let { command }: { command: IDeviceConfig } = $props();
  const open = openDevice();
  const stage = $derived(stageOf(command, $clock));
  const trial = $derived(
    trialOf(String(command.id), stage, open.heartbeat?.sys?.set),
  );
  const when = (moment: string) => ago(moment, $clock, $locale ?? undefined);
  let busy = $state(false);
  let problem = $state("");
  const cancel = async () => {
    busy = true;
    problem = "";
    try {
      await open.cancel(command.id);
    } catch (error) {
      console.error("Error canceling new settings:", error);
      problem = whyNot(error, t("It was not canceled. Try again in a moment."));
    }
    busy = false;
  };
</script>

<div class="grid gap-1 text-[13px]/5" role="status">
  {#if trial === "trying"}
    <Status wrap kind="new"
      >{$_t("The device tries them now. It keeps them once it is online with them, and goes back when that takes longer than half an hour.")}</Status
    >
  {:else if trial === "kept"}
    <Status wrap kind="online">{$_t("They work, and the device keeps them.")}</Status>
  {:else if trial === "unused"}
    <Status wrap kind="attention"
      >{$_t("The device has them, but is online in another way. So nobody knows yet whether they work.")}</Status
    >
  {:else if trial === "wifi"}
    <Status wrap kind="offline"
      >{$_t("The device could not join this WiFi, and went back to what it had.")}</Status
    >
  {:else if trial === "offline"}
    <Status wrap kind="offline"
      >{$_t("The device did not get online with them, and went back to what it had.")}</Status
    >
  {:else if trial === "restart"}
    <Status wrap kind="offline"
      >{$_t("The device restarted before it was sure of them, and went back to what it had.")}</Status
    >
  {:else if trial === "back"}
    <Status wrap kind="offline">{$_t("The device went back to what it had.")}</Status>
  {:else}
    <CommandStatus {command} />
  {/if}
  <p class="flex flex-wrap items-center gap-x-4 text-muted">
    {command.sentAt
      ? $_t("Sent {ago}", { values: { ago: when(command.sentAt) } })
      : $_t("Written {ago}", {
          values: { ago: when(command.createdAt as unknown as string) },
        })}
    {#if !trial && (stage === "waiting" || stage === "repeating")}
      <Button kind="text" {busy} onclick={cancel}>{$_t("Cancel")}</Button>
    {/if}
  </p>
  {#if problem}<p class="text-offline" role="alert">{problem}</p>{/if}
</div>
