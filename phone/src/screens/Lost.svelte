<script lang="ts">
  import { Button } from "../ui";
  import { _t } from "$lib/i18n";
  import type { FieldVisit } from "../visit.svelte";
  import Row from "../Row.svelte";
  let { visit }: { visit: FieldVisit } = $props();
  const checked = $derived(visit.checked);
</script>

<h1 tabindex="-1" class="outline-none!">{$_t("The link closed")}</h1>
<p class="text-muted">
  {$_t(
    "You may be out of range, the device restarted, or it was quiet for ten minutes. {name} goes on by itself.",
    { values: { name: visit.device?.device.name ?? "" } },
  )}
</p>
{#if checked}
  <ul>
    <Row
      row={{
        title: { id: "Last seen" },
        text: { id: checked.ready ? "Everything checked out" : "It still needed someone" },
        state: checked.ready ? "good" : "note",
      }}
    />
  </ul>
{/if}
<Button kind="main" class="big" onclick={() => visit.back()}
  >{$_t("Hold the button and reconnect")}</Button
>
<Button class="big" onclick={() => (visit.screen = "leave")}
  >{$_t("Finish the visit")}</Button
>
