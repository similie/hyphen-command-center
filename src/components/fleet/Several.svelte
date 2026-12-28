<script lang="ts">
  import { Button } from "$components/ui";
  import { _t } from "$lib";
  import { CloseOutline } from "flowbite-svelte-icons";
  /** Picks several of a list. */
  let {
    picked = $bindable(),
    all,
    href,
    label,
    none,
  }: {
    picked: string[];
    all: { id?: unknown; name: string }[];
    /** The page of one of them, without its id. */
    href: string;
    /** What to add, such as "Add a decoder". */
    label: string;
    /** What it means when nothing is picked. */
    none: string;
  } = $props();
  const others = $derived(all.filter(({ id }) => !picked.includes(String(id))));
</script>

<div class="grid gap-2.5">
  {#if picked.length}
    <ul class="grid gap-2">
      {#each picked as id, i (id)}
        {@const name = all.find((one) => one.id === id)?.name}
        <li
          class="flex items-center justify-between gap-2 rounded-lg border border-hairline py-1 pr-1 pl-3.5"
        >
          <span class="min-w-0 text-sm break-words">
            {#if name}<a class="link" href="{href}/{id}">{name}</a>
            {:else}{$_t("Something that was deleted")}{/if}
          </span>
          <Button class="px-3!" onclick={() => picked.splice(i, 1)}>
            <CloseOutline class="size-4" aria-hidden="true" />
            <span class="sr-only"
              >{$_t("Remove {name}", { values: { name: name ?? "" } })}</span
            >
          </Button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="text-[13px]/5 text-muted">{none}</p>
  {/if}
  {#if others.length}
    <select
      class="control"
      aria-label={label}
      value=""
      onchange={(event) => {
        if (event.currentTarget.value) picked.push(event.currentTarget.value);
        event.currentTarget.value = "";
      }}
    >
      <option value="">{label}</option>
      {#each others as { id, name } (id)}
        <option value={id}>{name}</option>
      {/each}
    </select>
  {/if}
</div>
