<script lang="ts">
  import { Button, Message, Switch } from "$components/ui";
  import { _t, clock, t } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { nameInWords } from "$lib/field/functions";
  import type { FlashSettings } from "$lib/flash-settings.svelte";
  import { isTyped, type AskedSetting } from "$lib/flashing";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  import SettingField from "./SettingField.svelte";
  /** What is asked before firmware is built. What is typed counts right away. */
  let {
    settings,
    disabled = false,
  }: { settings: FlashSettings; disabled?: boolean } = $props();

  let going = $state("");
  let problem = $state("");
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
        <SettingField {row} hint={hintOf(row)} error={errorOf(row)} {disabled} />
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
