<script lang="ts">
  import { Button, Message } from "$components/ui";
  import {
    _t,
    clock,
    DeviceModel,
    LocalSocket,
    siteConfig,
    t,
    type IDevice,
    type IDeviceProfile,
    type SocketMessage,
  } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { answersOf, longer, reported } from "$lib/flashing";
  import type { Setting } from "$lib/profiles";
  import { profileExpireTime } from "$lib/stores/deviceProfiles";
  import { onDestroy } from "svelte";
  import Log from "./Log.svelte";
  import Progress from "./Progress.svelte";
  import Settings from "./Settings.svelte";
  /** Builds firmware and lets the device fetch it. Nobody can stop it once it started. */
  let {
    device,
    profile,
    rows = $bindable(),
    busy = $bindable(false),
  }: {
    device: IDevice;
    profile: IDeviceProfile;
    rows: Setting[];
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

  const start = async () => {
    step = "building";
    percent = undefined;
    log = "";
    const api = new DeviceModel();
    try {
      const build = await api.build(device, answersOf($state.snapshot(rows)), say);
      if (!build) return fail(t("The firmware was not built. The log says why."));
      line(t("Build {build} is ready.", { values: { build: build.slice(0, 8) } }));
      // First listen, then ask: a quick device answers at once.
      listening = topic;
      LocalSocket.instance.listen(topic, hear);
      step = "sending";
      await api.updateOverTheAir(device.identity, build, $siteConfig.applicationApi);
    } catch (error) {
      console.error("Error updating a device over the air:", error);
      fail(whyNot(error, t("The update could not start. Try again in a moment.")));
    }
  };
</script>

{#if step === "asking"}
  <p>
    {$_t("Builds {name} firmware and sends it over the air.", {
      values: { name: profile.name },
    })}
  </p>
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
    <Settings bind:rows />
    <div>
      <Button kind="main" type="submit" disabled={!online}>{$_t("Flash device")}</Button>
    </div>
  </form>
{:else if step === "sure"}
  <div class="grid gap-3" role="group" aria-label={$_t("Are you sure?")}>
    <p>
      {$_t(
        "A wrong setting can take {name} offline. Newer HyphenOS goes back to the firmware before by itself when it can't get online within an hour. With older or other firmware, somebody may have to visit the device.",
        { values: { name: device.name } },
      )}
    </p>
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
