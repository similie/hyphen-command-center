<script lang="ts">
  import { _t } from "$lib/i18n";
  import type { FieldVisit } from "../visit.svelte";
  import Row from "../Row.svelte";
  /** One answer first: can I leave? The rows say why. */
  let { visit }: { visit: FieldVisit } = $props();
  const checked = $derived(visit.checked);
  const bad = $derived(checked?.rows.filter(({ state }) => state === "bad") ?? []);
  const others = $derived(checked?.rows.filter(({ state }) => state !== "bad") ?? []);
  const seconds = $derived(
    Math.max(0, Math.round((visit.now - visit.measuredAt) / 1000)),
  );
  const when = $derived(
    visit.latest?.sent === false
      ? $_t("Kept on the device, {seconds} seconds ago", { values: { seconds } })
      : seconds < 5
        ? $_t("Sent just now")
        : seconds < 120
          ? $_t("Sent {seconds} seconds ago", { values: { seconds } })
          : $_t("Sent {minutes} minutes ago", {
              values: { minutes: Math.floor(seconds / 60) },
            }),
  );
</script>

{#if !checked}
  <h1 tabindex="-1" class="outline-none!">{$_t("Asking the device")}</h1>
  <p class="text-muted" role="status">{$_t("This takes a few seconds.")}</p>
{:else}
  <div
    class="rounded-2xl px-5 py-[22px] {checked.ready
      ? 'bg-brand text-on-brand'
      : 'bg-warn text-ground'}"
    role="status"
  >
    <h1 tabindex="-1" class="text-[34px] outline-none!">
      {checked.ready ? $_t("You can leave") : $_t("Not ready to leave")}
    </h1>
    <p class="mt-1 text-[17px]">
      {checked.ready
        ? $_t("Everything checks out.")
        : $_t("{count, plural, one {One thing needs you.} other {# things need you.}}", {
            values: { count: bad.length },
          })}
    </p>
  </div>
  {#if bad.length}
    <ul class="grid gap-3.5">
      {#each bad as row (row.key)}<Row {row} />{/each}
    </ul>
  {/if}
  {#if checked.main && checked.main.value !== null}
    <div class="grid gap-0.5 border-b border-hairline pt-1 pb-3">
      <p>{checked.main.label}</p>
      <p class="text-[60px]/none font-medium tracking-[-0.04em]">
        {checked.main.value.toFixed(checked.main.decimals)}<span
          class="ml-1.5 text-lg font-normal tracking-normal text-muted"
          >{checked.main.unit}</span
        >
      </p>
      <p class="mt-1 text-[15px] text-muted">{when}</p>
    </div>
  {/if}
  <ul class="grid gap-3.5">
    {#each others as row (row.key)}<Row {row} />{/each}
  </ul>
  {#if visit.info}
    <p class="text-[15px] text-muted">
      {$_t("Firmware {version}", { values: { version: visit.info.version } })}
    </p>
  {/if}
{/if}
