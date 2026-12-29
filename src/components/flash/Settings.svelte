<script lang="ts">
  import { Field, Switch } from "$components/ui";
  import { _t, ConnectionTypeNames } from "$lib";
  import { nameInWords } from "$lib/field/functions";
  import { isTyped } from "$lib/flashing";
  import type { Setting } from "$lib/profiles";
  /** What the profile asks before it builds firmware. What is typed counts right away. */
  let {
    rows = $bindable(),
    disabled = false,
  }: { rows: Setting[]; disabled?: boolean } = $props();
  const isConnection = ({ key, kind }: Setting) =>
    key === "connection_type" && kind === "number";
</script>

{#if rows.length}
  <div class="grid items-start gap-5 min-[560px]:grid-cols-2">
    {#each rows as row (row.key)}
      {#if row.kind === "boolean"}
        <Switch
          label={nameInWords(row.key)}
          {disabled}
          checked={row.text === "true"}
          onchange={(on) => (row.text = String(on))}
        />
      {:else}
        <Field
          label={nameInWords(row.key)}
          hint={isTyped(row) ? "" : $_t("This one is changed in the profile.")}
        >
          {#snippet children(attributes)}
            {#if isConnection(row)}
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
    {/each}
  </div>
{/if}
