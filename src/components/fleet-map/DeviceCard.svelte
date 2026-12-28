<script lang="ts">
  import ReadingChart from "$components/fleet/ReadingChart.svelte";
  import ReadingValue from "$components/fleet/ReadingValue.svelte";
  import { Button, Panel, Status } from "$components/ui";
  import {
    _t,
    clock,
    DeviceModel,
    returned,
    siteUser,
    UserRoles,
    type DayOfReadings,
    type IDevice,
  } from "$lib";
  import { mainReading, readingsBefore, readingsOf } from "$lib/highlights";
  import type { Fleet } from "$lib/open-fleet.svelte";
  import { isPlaced } from "$lib/places";
  import { TITLES } from "$lib/problems";
  import { ago } from "$lib/time-zones";
  import { onMount } from "svelte";
  import { locale } from "svelte-i18n";
  import { stateInWords } from "./words";
  /** One device: what it measured, at the moment that the page shows. */
  let { fleet, device }: { fleet: Fleet; device: IDevice } = $props();

  const DAY = 24 * 60 * 60_000;
  let day = $state.raw<DayOfReadings>();
  let failed = $state(false);
  const load = async () => {
    failed = false;
    try {
      day = await new DeviceModel().readings(device.id);
    } catch (error) {
      console.error("Error reading the last day of a device:", error);
      failed = !day;
    }
  };
  onMount(() => {
    load();
  });
  let times = $returned;
  $effect(() => {
    if ($returned === times) return;
    times = $returned;
    load();
  });

  const one = $derived(
    fleet.latest.find((found) => found.device.id === device.id)!,
  );
  /** The day as it was read, and what came in since. */
  let since = $state.raw<DayOfReadings["messages"]>([]);
  $effect(() => {
    const { message } = one;
    if (!message) return;
    const at = +new Date(message.receivedAt);
    if (day && at > (since.at(-1)?.at ?? day.to))
      since = [...since, { at, content: message.content }];
  });
  const messages = $derived([
    ...(day?.messages ?? []),
    ...since.filter(({ at }) => at > (day?.to ?? 0)),
  ]);

  const readings = $derived.by(() => {
    const found = readingsBefore(one, fleet.highlights, messages, fleet.at + 30_000);
    if (found.length || !fleet.isNow) return found;
    return readingsOf(one, fleet.highlights, one.message?.content);
  });
  const main = $derived(
    mainReading(
      readings.some(({ show }) => show !== "number") && !device.meta?.mainReading
        ? readings.filter(({ show }) => show !== "number")
        : readings,
      device.meta?.mainReading,
    ),
  );
  const others = $derived(
    readings.filter((reading) => reading !== main && reading.state !== "missing").slice(0, 4),
  );
  const highlight = $derived(
    fleet.highlights.filter(({ id }) => String(id) === main?.highlight),
  );
  const points = $derived(
    main && main.show !== "number"
      ? messages.map(({ at, content }) => ({
          at,
          value:
            readingsOf(one, highlight, content).find(({ id }) => id === main.id)
              ?.value ?? null,
        }))
      : [],
  );
  const to = $derived(Math.max(messages.at(-1)?.at ?? 0, day?.to ?? 0, $clock));

  const connection = $derived(fleet.stateOf(device));
  const editable = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.MANAGER,
  );
</script>

<Panel title={$_t("Device")} flush>
  {#snippet aside()}
    <span class="text-[13px]/5"
      ><Status kind={connection}>{stateInWords(connection)}</Status></span
    >
  {/snippet}
  <div class="p-3.5">
    <h2 class="[overflow-wrap:anywhere]">{device.name}</h2>
    {#if connection === "offline" && fleet.isNow}
      <p class="text-[13px]/5 text-muted">
        {$_t("Last heard {ago}", {
          values: { ago: ago(device.lastTouched!, $clock, $locale ?? undefined) },
        })}
      </p>
    {/if}
    {#each fleet.isNow ? fleet.problems.of(device.id) : [] as problem (problem.id)}
      <p class="mt-1 text-[13px]/5">
        <a class="link" href="/events?problem={problem.id}"
          >{$_t(TITLES[problem.kind])}</a
        >
      </p>
    {/each}
    {#if main}
      <p
        class="mt-3 font-medium {main.state === 'ok'
          ? 'text-[40px]/[1.1] tracking-tight'
          : 'text-lg'}"
      >
        <ReadingValue reading={main} />
      </p>
      <p class="mt-1 mb-3 text-[13px]/5 text-muted">
        {points.length
          ? $_t("{label}, last 24 hours", { values: { label: main.label } })
          : main.label}
      </p>
      {#if points.length}
        <ReadingChart
          {points}
          reading={main}
          from={to - DAY}
          {to}
          mark={fleet.isNow ? undefined : fleet.at}
        />
      {/if}
    {:else if failed}
      <div class="mt-3 grid justify-items-start gap-3 text-muted">
        {$_t("The last 24 hours did not load.")}
        <Button onclick={load}>{$_t("Try again")}</Button>
      </div>
    {:else if !device.lastTouched}
      <p class="mt-2 text-muted">
        {$_t("This device has not sent anything yet.")}
      </p>
    {:else if day}
      <p class="mt-2 text-muted">
        {fleet.isNow
          ? $_t("Nobody said yet what its values mean.")
          : $_t("Nothing came from it in the hours before.")}
      </p>
    {:else}
      <span role="status" class="mt-3 block h-[150px] animate-pulse rounded-md bg-hairline/50"
        ><span class="sr-only">{$_t("Loading")}</span></span
      >
    {/if}
  </div>
  {#if others.length}
    <dl class="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-hairline p-3.5">
      {#each others as reading (reading.id)}
        <div>
          <dt class="text-[13px]/5 text-muted">{reading.label}</dt>
          <dd class="font-medium"><ReadingValue {reading} /></dd>
        </div>
      {/each}
    </dl>
  {/if}
  <div class="grid gap-3 border-t border-hairline p-3.5">
    {#if !isPlaced(device)}
      <p class="text-[13px]/5 text-muted">
        {$_t("It isn't on the map, because it has no location.")}
        {#if editable}
          <a class="link" href="/devices/{device.id}?open=details"
            >{$_t("Set location")}</a
          >
        {/if}
      </p>
    {/if}
    <Button kind="main" href="/devices/{device.id}">{$_t("Open device")}</Button>
  </div>
</Panel>
