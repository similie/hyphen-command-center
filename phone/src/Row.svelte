<script lang="ts">
  import { _t } from "$lib/i18n";
  import type { Row } from "$lib/field/check";
  /** One thing that was checked, and what to do about it. */
  let { row }: { row: Pick<Row, "title" | "text" | "state" | "help"> } = $props();
  const bad = $derived(row.state === "bad");
</script>

<li
  class="flex gap-3.5 {bad ? 'rounded-xl border border-warn p-3.5' : 'py-1'}"
>
  <span
    class="grid size-7 flex-none place-items-center rounded-full {bad
      ? 'bg-warn font-semibold text-ground'
      : row.state === 'note'
        ? 'bg-tint font-semibold text-ink'
        : 'bg-tint text-brand-text'}"
    aria-hidden="true"
  >
    {#if row.state === "good"}
      <svg viewBox="0 0 16 16" class="size-4"
        ><path
          d="M3 8.5l3.2 3.2L13 5"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        /></svg
      >
    {:else}{bad ? "!" : "i"}{/if}
  </span>
  <div class="min-w-0">
    <h2 class="text-base/6 tracking-normal">{$_t(row.title.id, { values: row.title.values })}</h2>
    <p class="break-words text-muted">
      {$_t(row.text.id, { values: row.text.values })}
    </p>
    {#if row.help}
      <p class="mt-1">{$_t(row.help.id, { values: row.help.values })}</p>
    {/if}
  </div>
</li>
