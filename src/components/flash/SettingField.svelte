<script lang="ts">
  import { Field, Switch } from "$components/ui";
  import { _t, ConnectionTypeNames } from "$lib";
  import { nameInWords } from "$lib/field/functions";
  import { isPassword, isTyped, type AskedSetting } from "$lib/flashing";
  /** One setting of a board, as the kind of control it needs. What is typed counts right away. */
  let {
    row,
    hint = "",
    error = "",
    disabled = false,
  }: { row: AskedSetting; hint?: string; error?: string; disabled?: boolean } = $props();
  let open = $state(false);
  const isConnection = $derived(row.key === "connection_type" && row.kind === "number");
</script>

{#if row.kind === "boolean"}
  <Switch
    label={nameInWords(row.key)}
    hint={error || hint}
    {disabled}
    checked={row.text === "true"}
    onchange={(on) => (row.text = String(on))}
  />
{:else}
  <Field label={nameInWords(row.key)} {hint} {error}>
    {#snippet children(attributes)}
      {#if isConnection}
        <select {...attributes} class="control" {disabled} bind:value={row.text}>
          {#each Object.entries(ConnectionTypeNames) as [value, name] (value)}
            <option {value}>{$_t(name)}</option>
          {/each}
        </select>
      {:else if row.kind === "number"}
        <input
          {...attributes}
          class="control"
          type="number"
          step="any"
          required={!!row.was}
          {disabled}
          value={row.text}
          oninput={(event) => (row.text = event.currentTarget.value)}
        />
      {:else if isPassword(row)}
        <div class="relative">
          <input
            {...attributes}
            class="control pr-20!"
            type={open ? "text" : "password"}
            autocomplete="new-password"
            autocapitalize="off"
            spellcheck="false"
            data-1p-ignore
            data-lpignore="true"
            placeholder={row.own && !row.own.unreadable ? "••••••••" : ""}
            {disabled}
            value={row.text}
            oninput={(event) => (row.text = event.currentTarget.value)}
          />
          {#if row.text}
            <button
              type="button"
              class="absolute inset-y-0 right-0 min-w-11 px-3 text-sm font-medium text-ink underline decoration-border-strong underline-offset-4 hover:decoration-ink"
              aria-pressed={open}
              aria-label={$_t("Show {name}", { values: { name: nameInWords(row.key) } })}
              onclick={() => (open = !open)}>{open ? $_t("Hide") : $_t("Show")}</button
            >
          {/if}
        </div>
      {:else}
        <input
          {...attributes}
          class="control"
          type="text"
          autocomplete="off"
          spellcheck="false"
          readonly={!isTyped(row)}
          {disabled}
          bind:value={row.text}
        />
      {/if}
    {/snippet}
  </Field>
{/if}
