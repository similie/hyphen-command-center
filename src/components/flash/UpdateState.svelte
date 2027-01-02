<script lang="ts">
  import { _t, clock } from "$lib";
  import type { DeviceUpdate } from "$lib/device-update.svelte";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  import Progress from "./Progress.svelte";
  /** How far an update over the air is, as long as it runs. */
  let { update }: { update: DeviceUpdate } = $props();
  const now = $derived(update.now);
</script>

{#if update.runs && now}
  {@const { asked, percent, reason, since, last } = now}
  {#if update.stage === "trial"}
    <Progress label={$_t("Waiting until it is back online")} />
    {#if $clock - since > 5 * 60_000}
      <p class="text-muted">
        {$_t("This takes longer than usual. Newer HyphenOS goes back to the firmware before by itself when it can't get online within an hour.")}
      </p>
    {/if}
  {:else if update.held}
    <Progress
      held
      {percent}
      label={percent
        ? $_t("Connection lost at {percent}%, waiting", { values: { percent } })
        : $_t("Connection lost, waiting")}
    />
    <p class="text-muted">
      {#if update.stage === "waiting"}
        {#if reason}{$_t("The device says: {reason}.", { values: { reason } })}{/if}
        {$_t("The device tries again by itself and carries on from there. After an hour it gives up and keeps the firmware it has.")}
      {:else}
        {$_t("The last word about it came {ago}. HyphenOS 0.2.2 and later carries on from there when it is back online, for up to an hour. Older versions give up and keep the firmware they have.", {
          values: { ago: ago(last, $clock, $locale ?? undefined) },
        })}
      {/if}
    </p>
  {:else}
    <Progress label={$_t("Sending over the air")} {percent} />
    {#if update.stage === "quiet"}
      <p class="text-muted">
        {#if asked}
          {$_t("The device has not answered yet. If it is offline, it still gets the update when it is back within 15 minutes.")}
        {:else}
          {$_t("The device says nothing at the moment. HyphenOS before 0.2.1 is silent during the download, which can take many minutes over a SIM card.")}
        {/if}
      </p>
    {/if}
  {/if}
{/if}
