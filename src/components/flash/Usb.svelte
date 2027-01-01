<script lang="ts">
  import { Button, Field, Message, Switch, Tabs } from "$components/ui";
  import { _t, DeviceModel, FirmwareModel, t, type IDevice, type IDeviceProfile } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import type { FinishedFirmware } from "$lib/finished.svelte";
  import type { FlashSettings } from "$lib/flash-settings.svelte";
  import { flashOptions, type FlashFile } from "$lib/flashing";
  import { Usb } from "$lib/usb.svelte";
  import { onDestroy, untrack } from "svelte";
  import Files from "./Files.svelte";
  import Finished from "./Finished.svelte";
  import Log from "./Log.svelte";
  import Progress from "./Progress.svelte";
  import Settings from "./Settings.svelte";
  /** Firmware through a cable: finished, built for this device, or files somebody has. */
  let {
    device,
    profile,
    settings,
    finished,
    busy = $bindable(false),
  }: {
    device: IDevice;
    profile?: IDeviceProfile;
    settings?: FlashSettings;
    /** Only when the profile says so. */
    finished?: FinishedFirmware;
    busy?: boolean;
  } = $props();

  const id = $props.id();
  const usb = new Usb();
  const options = $state(flashOptions());
  const possible = Usb.possible;
  let refused = $state(false);
  let done = $state<boolean>();
  let way = $state(untrack(() => (finished ? "finished" : "build")));
  /** What happens before anything is written. */
  let before = $state<"building" | "fetching">();
  $effect(() => {
    busy = usb.flashing;
  });
  onDestroy(() => void usb.disconnect());

  const connect = async () => {
    refused = !(await usb.connect());
  };

  const inside = async (zip: Blob): Promise<FlashFile[]> => {
    const { default: JSZip } = await import("jszip");
    const parts = await JSZip.loadAsync(zip);
    const files: FlashFile[] = [];
    for (const { type, address } of profile?.partitions ?? []) {
      const data = await parts.file(type)?.async("binarystring");
      if (data === undefined) {
        usb.say(t("{name} is not in this build, so it is left out.", { values: { name: type } }));
      } else files.push({ address: Number(address), data });
    }
    return files;
  };
  const build = async () => {
    const api = new DeviceModel();
    before = "building";
    try {
      const answers = (await settings?.answers()) ?? {};
      const made = await api.build(device, answers, usb.say);
      if (!made) throw new Error(t("The firmware was not built. The log says why."));
      const files = await inside(await api.buildArtifact(device.identity, made));
      if (!files.length) throw new Error(t("The build has nothing this profile puts on a board."));
      return files;
    } finally {
      before = undefined;
    }
  };
  /** The same firmware as every other board gets, and beside it what belongs to this one. */
  const fetchFinished = async (): Promise<FlashFile[]> => {
    before = "fetching";
    try {
      const answers = (await settings?.answers()) ?? {};
      const { files } = await new FirmwareModel().forBoard(
        finished!.chosen,
        String(device.id),
        answers,
      );
      return files.map(({ address, data }) => ({ address, data: atob(data) }));
    } finally {
      before = undefined;
    }
  };
  const flash = async (files: () => Promise<FlashFile[]>) => {
    done = undefined;
    done = await usb.flash(files, options, (error) =>
      whyNot(
        error,
        error instanceof Error && error.message
          ? error.message
          : t("Something went wrong. Try again in a moment."),
      ),
    );
  };

  const MODES = ["dio", "qio", "dout", "qout"];
  const SPEEDS = [["40m", "40 MHz"], ["26m", "26 MHz"], ["20m", "20 MHz"], ["80m", "80 MHz"]];
  const SIZES = ["4MB", "8MB", "16MB", "32MB"];
</script>

{#snippet advanced()}
  <details class="rounded-lg border border-hairline">
    <summary class="cursor-pointer px-3.5 py-3 text-sm font-medium"
      >{$_t("How the chip is written")}</summary
    >
    <div class="grid items-start gap-5 p-3.5 pt-2 min-[560px]:grid-cols-2">
      <Field label={$_t("Flash mode")}>
        {#snippet children(attributes)}
          <select {...attributes} class="control" disabled={usb.flashing} bind:value={options.flashMode}>
            {#each MODES as mode (mode)}<option value={mode}>{mode}</option>{/each}
          </select>
        {/snippet}
      </Field>
      <Field label={$_t("Flash frequency")}>
        {#snippet children(attributes)}
          <select {...attributes} class="control" disabled={usb.flashing} bind:value={options.flashFreq}>
            {#each SPEEDS as [value, name] (value)}<option {value}>{name}</option>{/each}
          </select>
        {/snippet}
      </Field>
      <Field label={$_t("Flash size")}>
        {#snippet children(attributes)}
          <select {...attributes} class="control" disabled={usb.flashing} bind:value={options.flashSize}>
            {#each SIZES as size (size)}<option value={size}>{size.replace("MB", " MB")}</option>{/each}
          </select>
        {/snippet}
      </Field>
      <Field label={$_t("Speed of writing, baud")}>
        {#snippet children(attributes)}
          <select {...attributes} class="control" disabled={usb.flashing} bind:value={options.baudRate}>
            {#each [115200, 230400, 460800, 921600] as rate (rate)}<option value={rate}>{rate}</option>{/each}
          </select>
        {/snippet}
      </Field>
      <div class="min-[560px]:col-span-2">
        <Switch
          label={$_t("Erase everything first")}
          hint={$_t("Also what the board has stored, such as its sensors.")}
          disabled={usb.flashing}
          bind:checked={options.eraseAll}
        />
      </div>
    </div>
  </details>
{/snippet}

{#if !possible}
  <Message kind="warning" title={$_t("This browser can't reach a USB port")}>
    {$_t("Open this page in Chrome or Edge on a computer.")}
  </Message>
{:else if !usb.connected && !usb.flashing}
  <p>{$_t("Plug the board into this computer, choose a baud rate, then connect.")}</p>
  <Field label={$_t("Baud rate")}>
    {#snippet children(attributes)}
      <select {...attributes} class="control" bind:value={usb.baudRate}>
        {#each [9600, 19200, 38400, 57600, 115200, 230400] as rate (rate)}
          <option value={rate}>{rate}</option>
        {/each}
      </select>
    {/snippet}
  </Field>
  {#if refused}
    <Message kind="problem" title={$_t("The board did not connect")}>
      {$_t("Another program may be using it, such as a serial monitor. Close that, and try again.")}
    </Message>
  {/if}
  <div>
    <Button kind="main" busy={usb.connecting} onclick={connect}>{$_t("Connect to device")}</Button>
  </div>
{:else}
  {#if usb.away}
    <Message kind="warning" title={$_t("The board is not on the cable any more")}>
      {$_t("Plug it in again, and this goes on by itself. If it doesn't, choose the board again.")}
    </Message>
  {/if}
  <div class="flex flex-wrap items-center justify-between gap-3">
    {#if usb.away}
      <Button busy={usb.connecting} onclick={connect}>{$_t("Choose the board again")}</Button>
    {:else}
      <p>{$_t("A board is connected for {name}.", { values: { name: device.name } })}</p>
    {/if}
    <div class="flex flex-wrap gap-3">
      {#if !usb.away}
        <Button disabled={usb.flashing} busy={usb.restarting} onclick={usb.restart}
          >{$_t("Restart the board")}</Button
        >
      {/if}
      <Button disabled={usb.flashing} onclick={usb.disconnect}>{$_t("Disconnect")}</Button>
    </div>
  </div>
  <Tabs
    label={$_t("What to put on the board")}
    tabs={[
      ...(finished ? [{ value: "finished", label: $_t("Finished firmware") }] : []),
      { value: "build", label: $_t("Build firmware") },
      { value: "files", label: $_t("Files I have") },
    ]}
    bind:current={way}
    panel="{id}-way"
  />
  <div id="{id}-way" role="tabpanel" aria-label={$_t("What to put on the board")} class="grid gap-5">
    {#if way === "files"}
      {@render advanced()}
      <Files disabled={usb.flashing || usb.away} onflash={(files) => flash(async () => files)} />
    {:else if !profile || !settings}
      <Message kind="warning" title={$_t("This device has no profile yet")}>
        {$_t("The profile says which firmware belongs on the board. Choose one under Edit device.")}
      </Message>
    {:else}
      <form
        class="grid gap-5"
        onsubmit={(event) => {
          event.preventDefault();
          flash(way === "finished" ? fetchFinished : build);
        }}
      >
        {#if way === "finished" && finished}
          <Finished {finished} disabled={usb.flashing} />
        {/if}
        <Settings {settings} disabled={usb.flashing} />
        {@render advanced()}
        <div>
          <Button kind="main" type="submit" busy={usb.flashing} disabled={usb.away ||
              settings.step !== "ready" ||
              (way === "finished" && !finished?.version)}
            >{way === "finished"
              ? $_t("Flash the finished firmware")
              : $_t("Flash with {name}", { values: { name: profile.name } })}</Button
          >
        </div>
      </form>
    {/if}
  </div>
  {#if usb.flashing}
    <Progress
      label={before === "building"
        ? $_t("Building firmware")
        : before === "fetching"
          ? $_t("Getting the firmware")
          : $_t("Writing to the board")}
      percent={before ? undefined : usb.percent}
    />
  {:else if done}
    <Message title={$_t("The new firmware is on the board")}>
      {$_t("It restarts now, and the log shows what it says.")}
    </Message>
  {:else if done === false}
    <Message kind="problem" title={$_t("The board was not flashed")}>
      {$_t("The log says why. You can try again.")}
    </Message>
  {/if}
  <Log label={$_t("What the board says")} text={usb.log} />
{/if}
