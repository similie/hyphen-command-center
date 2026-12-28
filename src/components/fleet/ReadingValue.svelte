<script lang="ts">
  import { _t, preferences } from "$lib";
  import { wordsFor, type Reading } from "$lib/highlights";
  import { locale } from "svelte-i18n";
  /** A value with its unit, or in words why there isn't one. */
  let {
    reading,
    asSet = false,
  }: {
    reading: Reading;
    /** In the unit it was set up with, where somebody is setting it up. */
    asSet?: boolean;
  } = $props();
  const { words } = $derived(
    wordsFor(reading, asSet ? "set" : $preferences.units, $locale ?? undefined),
  );
</script>

{#if reading.state === "ok" && reading.value !== null}
  {words(reading.value)}
{:else if reading.state === "none"}
  {$_t("No reading")}
{:else if reading.state === "shared"}
  {$_t("Two sensors send this under one name")}
{:else}
  {$_t("Not in the last message")}
{/if}
