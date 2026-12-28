<script lang="ts">
  import { Button } from "$components/ui";
  import { _t, type ParameterToForwardDetails } from "$lib";
  import { twiceIn } from "$lib/profiles";
  import { CloseOutline } from "flowbite-svelte-icons";
  /** The headers of a target, or what is added to its message. */
  let {
    rows = $bindable(),
    title,
    add,
  }: {
    rows: ParameterToForwardDetails[];
    title: string;
    add: string;
  } = $props();
  const twice = $derived(twiceIn(rows));
</script>

<fieldset class="grid gap-2.5">
  <legend class="mb-2 text-sm font-medium">{title}</legend>
  {#each rows as row, i (i)}
    <div
      class="grid grid-cols-[minmax(0,1fr)_44px] gap-2 border-b border-hairline pb-2.5 min-[620px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_44px] min-[620px]:border-0 min-[620px]:pb-0"
    >
      <input
        class="control font-mono"
        aria-label={$_t("Name")}
        placeholder={$_t("Name")}
        aria-invalid={twice.includes(i) || undefined}
        required
        autocapitalize="off"
        spellcheck="false"
        bind:value={row.key}
      />
      <Button
        class="px-0! min-[620px]:order-last"
        onclick={() => rows.splice(i, 1)}
      >
        <CloseOutline class="size-4" aria-hidden="true" />
        <span class="sr-only"
          >{$_t("Remove {name}", { values: { name: row.key } })}</span
        >
      </Button>
      <select
        class="control max-[619px]:col-span-2"
        aria-label={$_t("Where {name} comes from", { values: { name: row.key } })}
        bind:value={
          () => (row.derived ? "asked" : "same"),
          (from) => (row.derived = from === "asked")
        }
      >
        <option value="asked">{$_t("Asked each time")}</option>
        <option value="same">{$_t("Always the same")}</option>
      </select>
      {#if !row.derived}
        <input
          class="control font-mono max-[619px]:col-span-2"
          aria-label={$_t("Value of {name}", { values: { name: row.key } })}
          placeholder={$_t("Value")}
          required
          autocapitalize="off"
          spellcheck="false"
          bind:value={row.value}
        />
      {:else}
        <span class="self-center text-[13px]/5 text-muted max-[619px]:col-span-2"
          >{$_t("Typed in the forwarder")}</span
        >
      {/if}
    </div>
    {#if twice.includes(i)}
      <p class="text-[13px]/5 text-offline" role="alert">
        {$_t("{name} is in the list twice.", { values: { name: row.key.trim() } })}
      </p>
    {/if}
  {/each}
  <div>
    <Button onclick={() => rows.push({ key: "", value: "", derived: true })}
      >{add}</Button
    >
  </div>
</fieldset>
