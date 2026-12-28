<script lang="ts">
  import { _t } from "$lib";
  import { formatNumber, withUnit, type Reading } from "$lib/highlights";
  import { locale } from "svelte-i18n";
  /** A value with its unit, or in words why there isn't one. */
  let { reading }: { reading: Reading } = $props();
</script>

{#if reading.state === "ok" && reading.value !== null}
  {withUnit(
    formatNumber(reading.value, reading, $locale ?? undefined),
    reading.unit,
  )}
{:else if reading.state === "none"}
  {$_t("No reading")}
{:else if reading.state === "shared"}
  {$_t("Two sensors send this under one name")}
{:else}
  {$_t("Not in the last message")}
{/if}
