<script lang="ts">
  import ReadingValue from "$components/fleet/ReadingValue.svelte";
  import type { Line } from "$components/history/Look.svelte";
  import LookBack from "$components/history/LookBack.svelte";
  import { Button, Panel, Tabs } from "$components/ui";
  import { _t, clock, DeviceModel, preferences, siteUser, UserRoles } from "$lib";
  import {
    mainReading,
    pickedFirst,
    withoutMeaning,
    type Reading,
  } from "$lib/highlights";
  import { openDevice } from "$lib/open-device.svelte";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** The highlights of this device, and one of them over time. */
  const open = openDevice();
  const id = $props.id();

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
  /** When the page opened is long ago for the graph. */
  const opened = open.latest?.message?.receivedAt;
  const lineOf = (one: Reading): Line => ({
    key: one.id,
    reading: one,
    ask: (query) => new DeviceModel().history({ device: String(open.device.id), ...query }),
    newest:
      message &&
      message.receivedAt !== opened &&
      !message.maintenance &&
      one.state !== "missing"
        ? { at: Date.parse(message.receivedAt), value: one.value }
        : undefined,
  });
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
        <LookBack
          line={lineOf(reading)}
          others={readings.map(lineOf)}
          units={$preferences.units}
          timesIn={open.shownZone}
        />
      </div>
    {/if}
    {#if !numbersFirst}{@render plainNumbers()}{/if}
  {/if}
</Panel>
