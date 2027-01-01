<script lang="ts">
  import { Status } from "$components/ui";
  import { _t, clock, type CommandInput, type IDeviceConfig } from "$lib";
  import { CHANGE_SETTINGS, inWords, stageOf } from "$lib/commands";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** How far a command got. It only says "confirmed" when the device did. */
  let {
    command,
    input,
    when = false,
  }: {
    command: IDeviceConfig;
    /** To say its answer in words. */
    input?: CommandInput;
    /** Says when it was given too. */
    when?: boolean;
  } = $props();
  const stage = $derived(stageOf(command, $clock));
  const answer = $derived(inWords(input, command.value));
</script>

<span class="inline-flex flex-wrap items-baseline gap-x-2 text-[13px]/5">
  {#if stage === "waiting"}
    <Status wrap kind="new">{$_t("Waits for the next message of the device")}</Status>
  {:else if stage === "sent"}
    <Status wrap kind="new">{$_t("Sent, waiting for the device to answer")}</Status>
  {:else if stage === "repeating"}
    <Status wrap kind="attention"
      >{$_t("No answer yet. It is sent again after the next message.")}</Status
    >
  {:else if stage === "confirmed"}
    <Status wrap kind="online"
      >{command.actionName === CHANGE_SETTINGS
        ? $_t("Taken by the device")
        : $_t("Confirmed by the device")}</Status
    >
  {:else if stage === "answered"}
    <Status wrap kind="online"
      >{$_t("Answered: {answer}", { values: { answer } })}</Status
    >
  {:else if stage === "refused"}
    <Status wrap kind="offline"
      >{command.meta.reason
        ? $_t("Refused: {reason}", { values: { reason: command.meta.reason } })
        : $_t("Refused, with the answer {answer}", {
            values: { answer: command.value ?? "" },
          })}</Status
    >
  {:else if stage === "silent"}
    <Status wrap kind="attention"
      >{$_t("No answer. We don't know whether it worked.")}</Status
    >
  {:else if stage === "unsent"}
    <Status wrap kind="new">{$_t("Never sent. The device didn't report in time.")}</Status>
  {:else if stage === "canceled"}
    <Status wrap kind="new">{$_t("Canceled before it was sent")}</Status>
  {:else}
    <Status wrap kind="attention"
      >{$_t("Canceled after it was sent, so it may still have worked")}</Status
    >
  {/if}
  {#if when}
    <span class="text-muted"
      >{ago(
        command.sentAt ?? (command.createdAt as unknown as string),
        $clock,
        $locale ?? undefined,
      )}</span
    >
  {/if}
</span>
