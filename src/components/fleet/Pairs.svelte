<script lang="ts">
  import { Button } from "$components/ui";
  import { _t } from "$lib";
  import { twiceIn, type Pair } from "$lib/profiles";
  import { CloseOutline } from "flowbite-svelte-icons";
  /** Rows of a name and a value. */
  let {
    rows = $bindable(),
    names,
    values,
    add,
    required = false,
  }: {
    rows: Pair[];
    /** What the first column is, such as "Name in the message". */
    names: string;
    values: string;
    add: string;
    required?: boolean;
  } = $props();
  const twice = $derived(twiceIn(rows));
</script>

<div class="grid gap-2.5">
  {#if rows.length}
    <div
      class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] gap-2 text-[13px]/5 text-muted"
      aria-hidden="true"
    >
      <span>{names}</span><span>{values}</span>
    </div>
  {/if}
  {#each rows as row, i (i)}
    <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] gap-2">
      <input
        class="control font-mono"
        aria-label={names}
        aria-invalid={twice.includes(i) || undefined}
        {required}
        autocapitalize="off"
        spellcheck="false"
        bind:value={row.key}
      />
      <input
        class="control font-mono"
        aria-label={values}
        {required}
        autocapitalize="off"
        spellcheck="false"
        bind:value={row.text}
      />
      <Button class="px-0!" onclick={() => rows.splice(i, 1)}>
        <CloseOutline class="size-4" aria-hidden="true" />
        <span class="sr-only"
          >{$_t("Remove {name}", { values: { name: row.key } })}</span
        >
      </Button>
    </div>
    {#if twice.includes(i)}
      <p class="text-[13px]/5 text-offline" role="alert">
        {$_t("{name} is in the list twice.", { values: { name: row.key.trim() } })}
      </p>
    {/if}
  {/each}
  <div>
    <Button onclick={() => rows.push({ key: "", text: "" })}>{add}</Button>
  </div>
</div>
