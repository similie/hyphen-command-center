<script lang="ts">
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import { Button } from "$components/ui";
  import {
    _t,
    clock,
    DeviceConfigActionType,
    t,
    type IDeviceConfig,
  } from "$lib";
  import { stageOf } from "$lib/commands";
  import { whyNot } from "$lib/editing.svelte";
  import { openDevice } from "$lib/open-device.svelte";
  import { GET_POSITION } from "$lib/position";
  import CommandStatus from "./CommandStatus.svelte";
  import CommandValue from "./CommandValue.svelte";
  import PositionState from "./PositionState.svelte";
  /** One function of the device: what it does, its value, and how the last call went. */
  let {
    name,
    describes,
  }: {
    name: string;
    /** This person can say what a function does. */
    describes: boolean;
  } = $props();
  const open = openDevice();
  const type = DeviceConfigActionType.FUNCTION;
  const about = $derived(open.descriptionOf(type, name));
  const mine = $derived(
    open.commands.filter(
      (one) => one.actionType === type && one.actionName === name,
    ),
  );
  const last = $derived(mine[0]);
  const stage = $derived(last && stageOf(last, $clock));
  const DAY = 24 * 60 * 60 * 1000;
  const recent = $derived(
    last &&
      (last.state === 0 ||
        $clock - +new Date(last.createdAt as unknown as string) < DAY),
  );

  // The value it has now, as far as we know.
  let value = $state(
    open.commands.find(
      (one) =>
        one.actionType === type && one.actionName === name && one.state === 1,
    )?.data ?? "",
  );
  let busy = $state(false);
  let asking = $state(false);
  let problem = $state("");

  const run = async (work: () => Promise<unknown>) => {
    busy = true;
    problem = "";
    try {
      await work();
      if (about?.input.secret) value = "";
    } catch (error) {
      console.error("Error sending a command:", error);
      problem = whyNot(error, t("It was not sent. Try again in a moment."));
    }
    busy = false;
  };
  const call = (data = value, wait = false) =>
    run(() => open.give(type, name, about?.input.kind === "none" ? "" : data, wait));
  const again = ({ data }: IDeviceConfig) => call(data ?? "", true);
</script>

<li class="grid gap-2 px-3.5 py-3">
  <form
    class="grid items-center gap-x-4 gap-y-2 min-[620px]:grid-cols-[minmax(0,1fr)_auto]"
    onsubmit={(event) => {
      event.preventDefault();
      if (about?.confirm) asking = true;
      else call();
    }}
  >
    <div class="min-w-0">
      <h3><code class="text-[15px] font-normal break-all">{name}</code></h3>
      <p class="text-[13px]/5 text-muted">
        {about?.description ?? $_t("Nobody described this one yet")}
        {#if !about && describes}
          <a
            class="link text-ink"
            href="/admin/devices/commands/new?{new URLSearchParams({
              name,
              ...(open.device.profile && { profile: String(open.device.profile) }),
            })}">{$_t("Describe it")}</a
          >
        {/if}
      </p>
    </div>
    <div class="flex items-center gap-2">
      <div class="min-w-0 flex-1 min-[620px]:w-40 min-[620px]:flex-none">
        <CommandValue
          input={about?.input}
          label={$_t("Value for {name}", { values: { name } })}
          bind:value
        />
      </div>
      <Button type="submit" {busy}
        >{$_t("Call")}<span class="sr-only">&nbsp;{name}</span></Button
      >
    </div>
  </form>
  {#if problem}
    <p class="text-[13px]/5 text-offline" role="alert">{problem}</p>
  {/if}
  {#if recent}
    <div class="flex flex-wrap items-center gap-x-4" role="status">
      {#if name === GET_POSITION}
        <PositionState command={last} when />
      {:else}
        <CommandStatus command={last} when />
      {/if}
      {#if stage === "waiting" || stage === "repeating"}
        <Button kind="text" {busy} onclick={() => run(() => open.cancel(last.id))}
          >{$_t("Cancel")}</Button
        >
      {:else if (stage === "silent" || stage === "unsent") && !last.meta.secret}
        <Button kind="text" {busy} onclick={() => again(last)}
          >{$_t("Send it after the next message")}</Button
        >
      {/if}
    </div>
  {/if}
</li>

{#if about?.confirm}
  <DestroyModelModal
    bind:open={asking}
    onDestroy={() => call()}
    title={$_t("Call {name}?", { values: { name } })}
    body={about.confirm}
    btnText="Call"
  />
{/if}
