<script lang="ts">
  import { Button, Choices, Message } from "$components/ui";
  import {
    _t,
    clock,
    DeviceModel,
    t,
    type IDevice,
    type IDeviceProfile,
  } from "$lib";
  import type { DeviceUpdate } from "$lib/device-update.svelte";
  import { whyNot } from "$lib/editing.svelte";
  import type { FinishedFirmware } from "$lib/finished.svelte";
  import type { FlashSettings } from "$lib/flash-settings.svelte";
  import { longer, type Reported } from "$lib/flashing";
  import { profileExpireTime } from "$lib/stores/deviceProfiles";
  import { storyOf, wentBack } from "$lib/updates";
  import { onDestroy } from "svelte";
  import Finished from "./Finished.svelte";
  import Log from "./Log.svelte";
  import Progress from "./Progress.svelte";
  import Settings from "./Settings.svelte";
  import UpdateState from "./UpdateState.svelte";
  /** Lets the device fetch finished firmware, or its own build. Nobody can stop it once it started. */
  let {
    device,
    update,
    profile,
    settings,
    finished,
    busy = $bindable(false),
  }: {
    device: IDevice;
    update: DeviceUpdate;
    profile: IDeviceProfile;
    settings: FlashSettings;
    /** Only when the profile says so. */
    finished?: FinishedFirmware;
    busy?: boolean;
  } = $props();

  /** What happens in this window. The device carries on without it. */
  let step = $state<"asking" | "sure" | "building" | "refused">("asking");
  const follows = $derived(
    step !== "building" && step !== "refused" && !!update.stage,
  );
  let wanted = $state<"finished" | "build">("finished");
  const knows = $derived(!finished || finished.step === "ready");
  /** A device that has its settings inside its firmware would lose them. */
  const takesFinished = $derived(!!finished?.on.own);
  const what = $derived(finished?.on.signed ? "finished" : takesFinished ? wanted : "build");
  let log = $state("");
  let reason = $state("");
  let minutes = $state<number>();
  $effect(() => {
    profileExpireTime(device).then((time) => (minutes = time));
  });
  const online = $derived.by(() => {
    void $clock;
    return DeviceModel.isOnline(device.lastTouched, minutes);
  });
  $effect(() => {
    busy = step === "building";
  });
  const say = (text: string) => (log = longer(log, text));
  const line = (text: string) =>
    say(`${log && !log.endsWith("\n") ? "\n" : ""}${text}\n`);

  const inWords = (said: Reported) => {
    switch (said.status) {
      case "started":
        return $_t("The device fetches the new firmware.");
      case "waiting":
        return $_t("The download stopped at {percent}%: {reason}", {
          values: {
            percent: said.percent,
            reason: said.reason ?? $_t("The device gave no reason."),
          },
        });
      case "progress":
        return $_t("The download goes on.");
      case "rebooting":
        return $_t("The device restarts on the new firmware.");
      case "complete":
        return $_t("It is back online.");
      case "failed":
        return whyFailed(said);
    }
    return said.text;
  };
  const whyFailed = ({ reason, code }: { reason?: string; code?: number }) =>
    wentBack(reason)
      ? $_t("The device did not get online with the new firmware, so it went back to the one before.")
      : [reason ?? $_t("The device gave no reason."), code && `(${code})`]
          .filter(Boolean)
          .join(" ");
  const happened = $derived(
    storyOf(update.heard).reduce(
      (all, said) =>
        longer(all, `${all && !all.endsWith("\n") ? "\n" : ""}${inWords(said)}\n`),
      log,
    ),
  );
  const refuse = (why: string) => {
    step = "refused";
    reason = why;
    line(why);
  };
  const again = () => {
    update.forget();
    log = "";
    step = "asking";
  };
  // Somebody saw how it ended.
  onDestroy(() => {
    if (update.stage && !update.runs) update.forget();
  });

  const build = async (api: DeviceModel) => {
    step = "building";
    const made = await api.build(device, await settings.answers(), say);
    if (!made) return refuse(t("The firmware was not built. The log says why."));
    line(t("Build {build} is ready.", { values: { build: made.slice(0, 8) } }));
    return { buildId: made };
  };
  const start = async () => {
    log = "";
    const api = new DeviceModel();
    try {
      const order =
        what === "finished" ? { firmware: finished!.chosen } : await build(api);
      if (!order) return;
      step = "asking";
      await update.order(() => api.updateOverTheAir(device.identity, order));
    } catch (error) {
      console.error("Error updating a device over the air:", error);
      refuse(whyNot(error, t("The update could not start. Try again in a moment.")));
    }
  };
</script>

{#if follows}
  <UpdateState {update} />
  {#if update.runs}
    <p class="text-muted">{$_t("You can close this window. The device carries on by itself.")}</p>
  {:else if update.stage === "done"}
    <Message title={$_t("{name} is updated", { values: { name: device.name } })}>
      {$_t("It runs the new firmware and is back online.")}
    </Message>
  {:else if update.stage === "failed"}
    {@render failed(whyFailed(update.now!))}
  {:else if update.stage === "unknown"}
    <Message kind="warning" title={$_t("Nobody knows how the update ended")}>
      {$_t("The device did not say it. When it is back online, its page shows which firmware it runs.")}
      {#snippet actions()}
        <Button onclick={again}>{$_t("Try again")}</Button>
      {/snippet}
    </Message>
  {/if}
  <Log label={$_t("What happened")} text={happened} />
{:else if step === "asking"}
  {#if !finished}
    <p>
      {$_t("Builds {name} firmware and sends it over the air.", {
        values: { name: profile.name },
      })}
    </p>
  {/if}
  {#if !online}
    <Message kind="warning" title={$_t("This device is offline")}>
      {$_t("An update over the air can start when it is back online.")}
    </Message>
  {/if}
  <form
    class="grid gap-5"
    onsubmit={(event) => {
      event.preventDefault();
      step = "sure";
    }}
  >
    {#if finished && !knows}
      <Finished {finished} />
    {:else}
      {#if finished && !takesFinished}
        <Message title={$_t("This device needs one more build of its own")}>
          {$_t(
            "Its settings are still inside its firmware. Build it once with HyphenOS 0.2.0 or later. From then on it takes the finished firmware. With a cable it can get that right away.",
          )}
        </Message>
      {:else if finished && !finished.on.signed}
        <Choices
          legend={$_t("What to send")}
          choices={[
            {
              value: "finished",
              label: $_t("Finished firmware"),
              about: $_t("The same file for every board of this kind. This device keeps its settings."),
            },
            {
              value: "build",
              label: $_t("A build of its own"),
              about: $_t("Built from the repository of the profile, with the settings you choose here."),
            },
          ]}
          bind:value={wanted}
        />
      {/if}
      {#if what === "finished" && finished}
        <Finished {finished} />
        {#if finished.on.signed}
          <p class="text-[13px]/5 text-muted">
            {$_t("This device keeps its settings, and only takes signed firmware over the air. For a build of its own, use a cable.")}
          </p>
        {/if}
      {:else}
        <Settings {settings} />
      {/if}
    {/if}
    <div>
      <Button
        kind="main"
        type="submit"
        disabled={!online ||
          !knows ||
          (what === "finished" ? !finished?.version : settings.step !== "ready")}
        >{$_t("Flash device")}</Button
      >
    </div>
  </form>
{:else if step === "sure"}
  <div class="grid gap-3" role="group" aria-label={$_t("Are you sure?")}>
    {#if what === "finished" && finished?.version}
      {@const { software, version } = finished.version}
      <p>
        {$_t(
          "{name} gets {firmware}. When it can't get online with it within an hour, it goes back to the firmware before by itself.",
          { values: { name: device.name, firmware: `${software} ${version}` } },
        )}
      </p>
    {:else}
      <p>
        {$_t(
          "A wrong setting can take {name} offline. Newer HyphenOS goes back to the firmware before by itself when it can't get online within an hour. With older or other firmware, somebody may have to visit the device.",
          { values: { name: device.name } },
        )}
      </p>
    {/if}
    <p>{$_t("Once started, this can't be stopped.")}</p>
  </div>
  <div class="flex flex-wrap gap-2.5">
    <Button kind="destructive" onclick={start}>{$_t("Yes, flash device")}</Button>
    <Button onclick={() => (step = "asking")}>{$_t("Go back")}</Button>
  </div>
{:else}
  {#if step === "building"}
    <Progress label={$_t("Building firmware")} />
    <p class="text-muted">{$_t("This can take several minutes. Keep this window open until it is built.")}</p>
  {:else}
    {@render failed(reason)}
  {/if}
  <Log label={$_t("What happened")} text={log} />
{/if}

{#snippet failed(why: string)}
  <Message kind="problem" title={$_t("The update did not finish")}>
    {why}
    {#snippet actions()}
      <Button onclick={again}>{$_t("Try again")}</Button>
    {/snippet}
  </Message>
{/snippet}
