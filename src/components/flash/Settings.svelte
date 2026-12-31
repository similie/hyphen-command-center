<script lang="ts">
  import { Button, Field, Message, Switch } from "$components/ui";
  import { _t, clock, ConnectionTypeNames, t } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { nameInWords } from "$lib/field/functions";
  import type { FlashSettings } from "$lib/flash-settings.svelte";
  import { isPassword, isTyped, type AskedSetting } from "$lib/flashing";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** What is asked before firmware is built. What is typed counts right away. */
  let {
    settings,
    disabled = false,
  }: { settings: FlashSettings; disabled?: boolean } = $props();

  let shown = $state<string[]>([]);
  let going = $state("");
  let problem = $state("");
  const isConnection = ({ key, kind }: AskedSetting) =>
    key === "connection_type" && kind === "number";
  const hintOf = (row: AskedSetting) => {
    const { own } = row;
    if (own && !own.unreadable) {
      const values = { name: own.by, ago: ago(own.at, $clock, $locale ?? undefined) };
      return own.secret
        ? $_t("One is saved for this device, by {name}, {ago}. Nobody can read it. Write another to replace it.", { values })
        : $_t("Only for this device, by {name}, {ago}.", { values });
    }
    if (!isTyped(row)) return $_t("This one is changed in the profile.");
    return row.kind === "password" && settings.keep
      ? $_t("What you write here is kept encrypted, and nobody can read it again.")
      : "";
  };
  const errorOf = ({ own }: AskedSetting) =>
    own?.unreadable
      ? $_t("The one that was saved can't be read any more. Write it again, or use the profile's.")
      : "";
  const back = async (key: string) => {
    going = key;
    problem = "";
    try {
      await settings.back(key);
    } catch (error) {
      console.error("Error going back to the profile:", error);
      problem = whyNot(error, t("Nothing was changed. Try again in a moment."));
    } finally {
      going = "";
    }
  };
</script>

{#snippet control(row: AskedSetting)}
  {#if row.kind === "boolean"}
    <Switch
      label={nameInWords(row.key)}
      hint={errorOf(row) || hintOf(row)}
      {disabled}
      checked={row.text === "true"}
      onchange={(on) => (row.text = String(on))}
    />
  {:else}
    <Field label={nameInWords(row.key)} hint={hintOf(row)} error={errorOf(row)}>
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
        {:else if isPassword(row)}
          {@const open = shown.includes(row.key)}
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
                onclick={() =>
                  (shown = open
                    ? shown.filter((key) => key !== row.key)
                    : [...shown, row.key])}>{open ? $_t("Hide") : $_t("Show")}</button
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
{/snippet}

{#if settings.step === "failed"}
  <Message kind="problem" title={$_t("The settings of this device did not load")}>
    {$_t("Nothing was changed. Try again in a moment.")}
    {#snippet actions()}
      <Button onclick={settings.read}>{$_t("Try again")}</Button>
    {/snippet}
  </Message>
{:else if settings.step === "reading"}
  <p class="text-muted" role="status">{$_t("Loading")}</p>
{:else if settings.rows.length}
  <div class="grid items-start gap-5 min-[560px]:grid-cols-2">
    {#each settings.rows as row (row.key)}
      <div>
        {@render control(row)}
        {#if row.own}
          <Button
            kind="text"
            busy={going === row.key}
            disabled={disabled || !!going}
            onclick={() => back(row.key)}
            >{$_t("Use the profile's")}<span class="sr-only"
              >&nbsp;{nameInWords(row.key)}</span
            ></Button
          >
        {/if}
      </div>
    {/each}
  </div>
  {#if problem}
    <Message kind="problem" title={$_t("It was not changed")}>{problem}</Message>
  {/if}
  <Switch
    label={$_t("Keep changes for this device")}
    hint={settings.can
      ? $_t("The next time it is flashed, they are filled in already. Off uses them only for this time.")
      : $_t("This Hyphen can't keep them safely yet. Its ENV_SECRET_KEY needs exactly 32 characters.")}
    disabled={disabled || !settings.can}
    bind:checked={settings.keep}
  />
{/if}
