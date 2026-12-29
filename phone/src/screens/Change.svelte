<script lang="ts">
  import { _t } from "$lib/i18n";
  import type { FieldVisit } from "../visit.svelte";
  import Function from "./Function.svelte";
  let { visit }: { visit: FieldVisit } = $props();
</script>

<h1 tabindex="-1" class="outline-none!">{$_t("Change")}</h1>
{#if !visit.catalog}
  <p class="text-muted" role="status">{$_t("Asking the device what it can do.")}</p>
{:else}
  <ul class="grid">
    {#each visit.functions.offered as { name, about } (name)}
      <Function {visit} {name} {about} />
    {:else}
      <li class="text-muted">{$_t("Nobody described what this device can do yet.")}</li>
    {/each}
  </ul>
  {#if visit.functions.unknown}
    <p class="text-[15px] text-muted">
      {$_t(
        "{count, plural, one {One more function isn't described yet.} other {# more functions aren't described yet.}} Someone can do that in Command Center.",
        { values: { count: visit.functions.unknown } },
      )}
    </p>
  {/if}
{/if}
