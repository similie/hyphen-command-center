<script lang="ts">
  import ReadingValue from "$components/fleet/ReadingValue.svelte";
  import { Button, Panel } from "$components/ui";
  import { _t, clock, DeviceConfigActionType, t, type IDeviceConfig } from "$lib";
  import { isOpen, SENSOR_COMMANDS, stageOf } from "$lib/commands";
  import { whyNot } from "$lib/editing.svelte";
  import { DeviceModel } from "$lib/api";
  import { FROM_PROFILE } from "$lib/highlights";
  import { openDevice } from "$lib/open-device.svelte";
  import CommandStatus from "./CommandStatus.svelte";
  import SensorSettings from "./SensorSettings.svelte";
  /** The sensors of this device, what they measure now, and what is still on its way. */
  const open = openDevice();
  const { add, remove, list } = SENSOR_COMMANDS;
  let configuring = $state<string>();
  let busy = $state(false);
  let problem = $state<{ key: string; words: string }>();

  const SHOWN = {
    line: "Line chart",
    bar: "Bar chart",
    number: "Number only",
  };
  const calls = $derived(
    open.commands.filter(
      ({ actionType }) => actionType === DeviceConfigActionType.FUNCTION,
    ),
  );
  /** The newest thing that was asked about one sensor. */
  const asked = (key: string) =>
    calls.find(
      ({ actionName, data }) =>
        data === key && (actionName === add || actionName === remove),
    );
  const rows = $derived([
    ...open.sensors.map(({ key, sensor }) => {
      const known = open.library.find(({ id }) => id === sensor);
      const setting = open.latest?.settings.find((one) => one.key === key);
      const name = known?.name ?? $_t("A sensor that isn't in the library");
      return {
        key,
        sensor: known,
        name: setting?.nickname ? `${name}, ${setting.nickname}` : name,
        readings: open.readings.filter(({ sensorKey }) => sensorKey === key),
        asked: asked(key),
      };
    }),
    // What comes from the profile has no sensor, but can be shown differently too.
    ...(open.readings.some(({ sensorKey }) => !sensorKey)
      ? [
          {
            key: FROM_PROFILE,
            sensor: undefined,
            name: $_t("From the profile"),
            readings: open.readings.filter(({ sensorKey }) => !sensorKey),
            asked: undefined,
          },
        ]
      : []),
  ]);
  const refresh = $derived(calls.find(({ actionName }) => actionName === list));
  const refreshing = $derived(
    !!refresh && isOpen(stageOf(refresh, $clock)) && !!refresh.sentCount,
  );
  const JUST = 5 * 60_000;
  const justNow = $derived(
    !!refresh &&
      $clock - +new Date(refresh.createdAt as unknown as string) < JUST,
  );

  const run = async (key: string, work: () => Promise<unknown>) => {
    busy = true;
    problem = undefined;
    try {
      await work();
    } catch (error) {
      console.error("Error with the sensors of a device:", error);
      problem = {
        key,
        words: whyNot(error, t("Nothing was changed. Try again in a moment.")),
      };
    }
    busy = false;
  };
  const ask = () =>
    run("", async () => {
      open.know((await new DeviceModel().refreshSensors(open.device.id)).command);
    });
  const again = ({ actionName, data }: IDeviceConfig, key: string) =>
    run(key, () =>
      open.give(DeviceConfigActionType.FUNCTION, actionName, data ?? "", true),
    );
  const takeOff = (key: string) =>
    run(key, async () => {
      await new DeviceModel().removeSensor(open.device.id, key, true);
      await open.loadLatest();
    });
</script>

<Panel title={$_t("On this device")} flush>
  {#snippet aside()}
    {#if open.manages && open.registration && open.offers(list)}
      <Button kind="text" busy={busy || refreshing} onclick={ask}
        >{$_t("Refresh from device")}</Button
      >
    {/if}
  {/snippet}
  {#if refresh && justNow}
    <p class="border-b border-hairline px-3.5 py-2.5" role="status">
      <CommandStatus command={refresh} />
    </p>
  {/if}
  {#if problem?.key === ""}
    <p class="px-3.5 pt-3 text-[13px]/5 text-offline" role="alert">
      {problem.words}
    </p>
  {/if}
  {#if rows.length}
    <ul class="divide-y divide-hairline">
      {#each rows as row (row.key)}
        {@const stage = row.asked && stageOf(row.asked, $clock)}
        <li class="item">
          <div class="min-w-0">
            <h3>{row.name}</h3>
            {#if row.key !== FROM_PROFILE}
              <p class="text-[13px]/5 text-muted"><code>{row.key}</code></p>
            {/if}
            {#if row.readings.length}
              <dl class="mt-2 grid gap-1 text-sm">
                {#each row.readings as reading (reading.id)}
                  <div
                    class="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-x-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]"
                  >
                    <dt class="text-muted">{reading.name}</dt>
                    <dd class="font-medium">
                      {#if open.latest?.message}
                        <ReadingValue {reading} />
                      {:else}
                        {$_t("No data yet")}
                      {/if}
                    </dd>
                    <dd class="text-[13px]/5 text-muted sm:text-sm">
                      {$_t(SHOWN[reading.show])}
                    </dd>
                  </div>
                {/each}
              </dl>
            {:else if row.sensor}
              <p class="mt-1 text-[13px]/5 text-muted">
                {$_t("Nothing of it is shown. Its values are stored and forwarded.")}
              </p>
            {/if}
            {#if row.asked && stage && stage !== "confirmed" && stage !== "canceled"}
              <div class="mt-2 flex flex-wrap items-center gap-x-4" role="status">
                <span class="text-[13px]/5 text-muted">
                  {row.asked.actionName === add
                    ? $_t("Adding it.")
                    : $_t("Taking it off.")}
                  <CommandStatus command={row.asked} />
                </span>
                {#if open.manages && !isOpen(stage)}
                  <Button
                    kind="text"
                    {busy}
                    onclick={() => again(row.asked!, row.key)}
                    >{$_t("Ask again after its next message")}</Button
                  >
                  <Button kind="text" {busy} onclick={() => takeOff(row.key)}
                    >{$_t("Take it off this list")}</Button
                  >
                {/if}
              </div>
            {/if}
            {#if problem?.key === row.key}
              <p class="mt-1 text-[13px]/5 text-offline" role="alert">
                {problem.words}
              </p>
            {/if}
          </div>
          {#if open.manages}
            <Button onclick={() => (configuring = row.key)}
              >{$_t("Configure")}<span class="sr-only">&nbsp;{row.name}</span
              ></Button
            >
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p class="px-3.5 py-4 text-muted">
      {$_t("No sensors yet.")}
      {open.manages
        ? $_t("Add what is connected, so that its values get a meaning.")
        : ""}
    </p>
  {/if}
</Panel>

{#if configuring}
  <SensorSettings sensorKey={configuring} onclose={() => (configuring = undefined)} />
{/if}
