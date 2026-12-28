<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button, Dialog, Field, Panel } from "$components/ui";
  import { _t, DeviceModel, t, type ISensor } from "$lib";
  import { SENSOR_COMMANDS } from "$lib/commands";
  import { whyNot } from "$lib/editing.svelte";
  import { openDevice } from "$lib/open-device.svelte";
  import { roomFor, type Room } from "$lib/sensors";
  import { highlightsFrom } from "$lib/words";
  import { locale } from "svelte-i18n";
  /** Everything in the library, and why something doesn't fit on this device. */
  const open = openDevice();
  let search = $state("");
  let busy = $state("");
  let problem = $state<{ id: string; words: string }>();
  let choosing = $state<{ sensor: ISensor; pins: string[] }>();
  let pin = $state("");

  const current = $derived(
    open.sensors.flatMap(({ key, sensor }) => {
      const known = open.library.find(({ id }) => id === sensor);
      return [{ id: sensor, sensorType: known?.sensorType ?? "", key } as any];
    }),
  );
  const most = $derived(open.profile?.sensorLimit);
  const isFull = $derived(!!most && current.length >= most);
  const rows = $derived(
    open.library
      .filter((sensor) =>
        `${sensor.name} ${sensor.identity}`
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
      )
      .map((sensor) => ({ sensor, room: roomFor(sensor, current, most) }))
      .sort((a, b) => Number(!!a.room.full) - Number(!!b.room.full)),
  );
  const why = (sensor: ISensor, full: NonNullable<Room["full"]>) =>
    ({
      same: $_t("A device can have {max} at most", { values: { max: sensor.max } }),
      device: $_t("The device is full"),
      pins: $_t("Every pin it can use is taken: {pins}", {
        values: { pins: (sensor.pins ?? []).join(", ") },
      }),
      here: $_t("Already on this device"),
    })[full];
  const measures = (sensor: ISensor) =>
    new Intl.ListFormat($locale ?? undefined).format([
      ...new Set(
        highlightsFrom(open.highlights, "sensor", sensor.id as string).map(
          ({ highlight, source }) => source.label ?? highlight.name,
        ),
      ),
    ]);

  const add = async (sensor: ISensor, on?: string) => {
    busy = String(sensor.id);
    problem = undefined;
    try {
      const { command } = await new DeviceModel().addSensor(
        open.device.id,
        sensor.identity,
        on,
      );
      if (command) open.know(command);
      choosing = undefined;
      await open.loadLatest();
      const values = { name: sensor.name };
      Toast.success(
        command
          ? t("{name} is listed. The device still has to confirm it.", { values })
          : t("{name} was added to the list", { values }),
        5000,
      );
    } catch (error) {
      console.error("Error adding a sensor:", error);
      problem = {
        id: String(sensor.id),
        words: whyNot(error, t("Nothing was changed. Try again in a moment.")),
      };
    }
    busy = "";
  };
  const start = (sensor: ISensor, { pins = [] }: Room) => {
    if (pins.length < 2) return add(sensor, pins[0]);
    problem = undefined;
    pin = pins[0];
    choosing = { sensor, pins };
  };
</script>

<Panel title={$_t("Add a sensor")} flush>
  {#snippet aside()}
    <Button kind="text" href="/sensors">{$_t("Sensor library")}</Button>
  {/snippet}
  {#if isFull}
    <p class="border-b border-hairline px-3.5 py-3 text-[13px]/5 text-warn">
      {$_t("This device already has the most it can hold, {most}.", {
        values: { most: most as number },
      })}
    </p>
  {:else if !open.offers(SENSOR_COMMANDS.add)}
    <p class="border-b border-hairline px-3.5 py-3 text-[13px]/5 text-muted">
      {$_t(
        "This device doesn't take sensors from here. Adding one only says what is connected, so that its values get a meaning.",
      )}
    </p>
  {/if}
  {#if open.library.length > 8}
    <div class="border-b border-hairline p-3.5">
      <input
        class="control"
        type="search"
        aria-label={$_t("Search the library")}
        placeholder={$_t("Search the library")}
        bind:value={search}
      />
    </div>
  {/if}
  {#if rows.length}
    <ul class="max-h-[520px] divide-y divide-hairline overflow-y-auto" data-scroll>
      {#each rows as { sensor, room } (sensor.id)}
        <li class="flex items-center justify-between gap-3 px-3.5 py-3">
          <div class="min-w-0">
            <h3>{sensor.name}</h3>
            <p class="text-[13px]/5 text-muted">
              {room.full
                ? why(sensor, room.full)
                : measures(sensor) || $_t("Nobody said yet what it measures")}
            </p>
            {#if problem?.id === sensor.id && !choosing}
              <p class="text-[13px]/5 text-offline" role="alert">
                {problem?.words}
              </p>
            {/if}
          </div>
          <Button
            disabled={!!room.full || !!busy}
            busy={busy === sensor.id}
            onclick={() => start(sensor, room)}
            >{$_t("Add")}<span class="sr-only">&nbsp;{sensor.name}</span></Button
          >
        </li>
      {/each}
    </ul>
  {:else}
    <p class="px-3.5 py-4 text-muted">
      {open.library.length
        ? $_t("Nothing in the library has that name.")
        : $_t("The library is empty.")}
    </p>
  {/if}
</Panel>

{#if choosing}
  {@const { sensor, pins } = choosing}
  <Dialog
    open
    title={$_t("Add {name}", { values: { name: sensor.name } })}
    onclose={() => (choosing = undefined)}
  >
    <form
      id="add-sensor"
      class="grid gap-4"
      onsubmit={(event) => {
        event.preventDefault();
        add(sensor, pin);
      }}
    >
      <Field
        label={$_t("Pin")}
        hint={$_t("Where it is connected. Pins that are taken are left out.")}
      >
        {#snippet children(attributes)}
          <select {...attributes} class="control" bind:value={pin}>
            {#each pins as one (one)}<option value={one}>{one}</option>{/each}
          </select>
        {/snippet}
      </Field>
      {#if problem}
        <p class="text-[13px]/5 text-offline" role="alert">{problem.words}</p>
      {/if}
    </form>
    {#snippet footer()}
      <Button onclick={() => (choosing = undefined)}>{$_t("Cancel")}</Button>
      <Button kind="main" type="submit" form="add-sensor" busy={!!busy}
        >{$_t("Add sensor")}</Button
      >
    {/snippet}
  </Dialog>
{/if}
