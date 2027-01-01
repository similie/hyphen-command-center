<script lang="ts">
  import { Button, Choices, Message } from "$components/ui";
  import {
    _t,
    clock,
    DeviceModel,
    LocalSocket,
    t,
    type IDevice,
    type IDeviceProfile,
    type SocketMessage,
  } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import type { FinishedFirmware } from "$lib/finished.svelte";
  import type { FlashSettings } from "$lib/flash-settings.svelte";
  import { longer, reported } from "$lib/flashing";
  import { profileExpireTime } from "$lib/stores/deviceProfiles";
  import { onDestroy } from "svelte";
  import Finished from "./Finished.svelte";
  import Log from "./Log.svelte";
  import Progress from "./Progress.svelte";
  import Settings from "./Settings.svelte";
  /** Lets the device fetch finished firmware, or its own build. Nobody can stop it once it started. */
  let {
    device,
    profile,
    settings,
    finished,
    busy = $bindable(false),
  }: {
    device: IDevice;
    profile: IDeviceProfile;
    settings: FlashSettings;
    /** Only when the profile says so. */
    finished?: FinishedFirmware;
    busy?: boolean;
  } = $props();

  type Step =
    | "asking"
    | "sure"
    | "building"
    | "sending"
    | "trial"
    | "done"
    | "failed";
  let step = $state<Step>("asking");
  let wanted = $state<"finished" | "build">("finished");
  const knows = $derived(!finished || finished.step === "ready");
  /** A device that has its settings inside its firmware would lose them. */
  const takesFinished = $derived(!!finished?.on.own);
  const what = $derived(finished?.on.signed ? "finished" : takesFinished ? wanted : "build");
  let percent = $state<number>();
  let log = $state("");
  let reason = $state("");
  let restarted = $state(0);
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

  const topic = $derived(`device/${device.identity}/ota/ack`);
  let listening: string | undefined;
  const hear = ({ message }: SocketMessage) => {
    const said = reported(message);
    if (said.status === "started") {
      step = "sending";
      line(t("The device fetches the new firmware."));
    } else if (said.status === "progress") {
      step = "sending";
      percent = said.percent;
    } else if (said.status === "rebooting") {
      step = "trial";
      restarted = Date.now();
      line(t("The device restarts on the new firmware."));
    } else if (said.status === "complete") {
      step = "done";
      line(t("It is back online."));
      quiet();
    } else if (said.status === "failed") {
      fail(
        [said.reason ?? t("The device gave no reason."), said.code && `(${said.code})`]
          .filter(Boolean)
          .join(" "),
      );
    } else if (said.status === "other") line(said.text);
  };
  const quiet = () => {
    if (listening) LocalSocket.instance.forget(listening, hear);
    listening = undefined;
  };
  const fail = (why: string) => {
    step = "failed";
    reason = why;
    line(why);
    quiet();
  };
  onDestroy(quiet);

  const build = async (api: DeviceModel) => {
    step = "building";
    const made = await api.build(device, await settings.answers(), say);
    if (!made) return fail(t("The firmware was not built. The log says why."));
    line(t("Build {build} is ready.", { values: { build: made.slice(0, 8) } }));
    return { buildId: made };
  };
  const start = async () => {
    percent = undefined;
    log = "";
    const api = new DeviceModel();
    try {
      const order =
        what === "finished" ? { firmware: finished!.chosen } : await build(api);
      if (!order) return;
      // First listen, then ask: a quick device answers at once.
      listening = topic;
      LocalSocket.instance.listen(topic, hear);
      step = "sending";
      await api.updateOverTheAir(device.identity, order);
    } catch (error) {
      console.error("Error updating a device over the air:", error);
      fail(whyNot(error, t("The update could not start. Try again in a moment.")));
    }
  };
</script>

{#if step === "asking"}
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
  {:else if step === "sending"}
    <Progress label={$_t("Sending over the air")} {percent} />
    <p class="text-muted">{$_t("You can close this window. The device carries on by itself.")}</p>
  {:else if step === "trial"}
    <Progress label={$_t("Waiting until it is back online")} />
    {#if $clock - restarted > 5 * 60_000}
      <p class="text-muted">
        {$_t("This takes longer than usual. You can close this window, and look at its status later.")}
      </p>
    {/if}
  {:else if step === "done"}
    <Message title={$_t("{name} is updated", { values: { name: device.name } })}>
      {$_t("It runs the new firmware and is back online.")}
    </Message>
  {:else}
    <Message kind="problem" title={$_t("The update did not finish")}>
      {reason}
      {#snippet actions()}
        <Button onclick={() => (step = "asking")}>{$_t("Try again")}</Button>
      {/snippet}
    </Message>
  {/if}
  <Log label={$_t("What happened")} text={log} />
{/if}
