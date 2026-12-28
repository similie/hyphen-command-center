<script lang="ts">
  import ReadingChart from "$components/fleet/ReadingChart.svelte";
  import ReadingValue from "$components/fleet/ReadingValue.svelte";
  import { Button, Panel, Tabs } from "$components/ui";
  import { _t, clock, siteUser, UserRoles } from "$lib";
  import {
    mainReading,
    pickedFirst,
    readingsOf,
    withoutMeaning,
  } from "$lib/highlights";
  import { openDevice } from "$lib/open-device.svelte";
  import { ago, offsetIn } from "$lib/time-zones";
  import { onMount } from "svelte";
  import { locale } from "svelte-i18n";
  /** The highlights of this device, and one of them over 24 hours. */
  const open = openDevice();
  const id = $props.id();

  let failed = $state(false);
  const loadDay = () =>
    open.loadDay().then(
      () => (failed = false),
      (error) => {
        console.error("Error reading the last day:", error);
        failed = true;
      },
    );
  onMount(() => {
    loadDay();
  });

  const message = $derived(open.latest?.message);
  const readings = $derived(
    pickedFirst(open.readings, open.device.meta?.mainReading),
  );
  const charts = $derived(readings.filter(({ show }) => show !== "number"));
  const numbers = $derived(readings.filter(({ show }) => show === "number"));
  /** Somebody picked one that has no chart. */
  const numbersFirst = $derived(
    numbers[0] && numbers[0].id === open.device.meta?.mainReading,
  );
  const main = $derived(mainReading(charts, open.device.meta?.mainReading));
  let picked = $state("");
  const reading = $derived(charts.find((one) => one.id === picked) ?? main);
  const highlight = $derived(
    open.highlights.filter((one) => String(one.id) === reading?.highlight),
  );
  const points = $derived(
    reading && open.day && open.latest
      ? open.day.messages.map(({ at, content }) => ({
          at,
          value:
            readingsOf(open.latest!, highlight, content).find(
              (one) => one.id === reading.id,
            )?.value ?? null,
        }))
      : [],
  );
  const unknown = $derived(withoutMeaning(message?.content, open.readings));
  const explains = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.USER_MANAGER,
  );
</script>

{#snippet plainNumbers()}
  {#if numbers.length}
    <dl
      class="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4 border-hairline p-3.5 {!reading
        ? ''
        : numbersFirst
          ? 'border-b'
          : 'border-t'}"
    >
      {#each numbers as one (one.id)}
        <div>
          <dt class="text-[13px]/5 text-muted">{one.label}</dt>
          <dd class="font-medium"><ReadingValue reading={one} /></dd>
        </div>
      {/each}
    </dl>
  {/if}
{/snippet}

<Panel title={$_t("Readings")} flush>
  {#snippet aside()}
    {#if open.readings.length && open.manages}
      <Button kind="text" href="/devices/{open.device.id}/sensors"
        >{$_t("Change what is shown")}</Button
      >
    {/if}
  {/snippet}
  {#if !message}
    <p class="px-3.5 py-4 text-muted">
      {open.device.lastTouched
        ? $_t("No readings yet. The device is there, but it only sent messages about itself.")
        : $_t("No messages yet. Open Flash utilities to load firmware and certificates over USB.")}
    </p>
  {:else if !open.readings.length}
    <div class="grid justify-items-start gap-3 px-3.5 py-4 text-muted">
      <p>
        {unknown.length
          ? $_t("{count, plural, one {It sends one value, and nobody said yet what it means.} other {It sends # values, and nobody said yet what they mean.}}", { values: { count: unknown.length } })
          : $_t("The last message has no numbers in it.")}
      </p>
      {#if unknown.length && explains}
        <Button href="/highlights">{$_t("Open Highlights")}</Button>
      {/if}
    </div>
  {:else}
    {#if numbersFirst}{@render plainNumbers()}{/if}
    {#if reading}
      {#if charts.length > 1}
        <div class="px-3.5">
          <Tabs
            label={$_t("Readings")}
            tabs={charts.map((one) => ({ value: one.id, label: one.label }))}
            panel={id}
            bind:current={() => reading.id, (value) => (picked = value)}
          />
        </div>
      {/if}
      <div
        {id}
        class="p-3.5"
        role={charts.length > 1 ? "tabpanel" : undefined}
        aria-label={charts.length > 1 ? reading.label : undefined}
      >
        {#if charts.length === 1}
          <p class="text-[13px]/5 text-muted">{reading.label}</p>
        {/if}
        <p
          class="font-medium {reading.state === 'ok'
            ? 'text-[44px]/[1.1] tracking-tight'
            : 'text-xl'}"
        >
          <ReadingValue {reading} />
        </p>
        <p class="mt-1 mb-4 text-[13px]/5 text-muted">
          {ago(message.receivedAt, $clock, $locale ?? undefined)}
          {#if message.maintenance}
            <span class="text-warn">{$_t("Marked as maintenance")}</span>
          {/if}
        </p>
        {#if open.day}
          <ReadingChart
            {points}
            {reading}
            from={open.day.from}
            to={open.day.to}
            zone={open.shownZone}
          />
          {#if open.shownZone !== open.zone}
            <p class="mt-1 text-[13px]/5 text-muted">
              {$_t("Times are {zone}, not those of the device.", {
                values: { zone: offsetIn(open.shownZone, $clock) },
              })}
            </p>
          {/if}
          {#if !points.some(({ value }) => value !== null)}
            <p class="text-muted">{$_t("Nothing in the last 24 hours.")}</p>
          {/if}
          {#if !open.day.complete}
            <p class="mt-1 text-[13px]/5 text-muted">
              {$_t("It sent more than fits here, so the chart starts later.")}
            </p>
          {/if}
        {:else if failed}
          <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-muted">
            {$_t("The last 24 hours did not load.")}
            <Button onclick={loadDay}>{$_t("Try again")}</Button>
          </div>
        {:else}
          <span
            role="status"
            class="block h-[180px] animate-pulse rounded-md bg-hairline/50"
            ><span class="sr-only">{$_t("Loading")}</span></span
          >
        {/if}
      </div>
    {/if}
    {#if !numbersFirst}{@render plainNumbers()}{/if}
  {/if}
</Panel>
