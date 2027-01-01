<script lang="ts">
  import SettingField from "$components/flash/SettingField.svelte";
  import { Button, Drawer, Message } from "$components/ui";
  import { _t, clock, t } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { nameInWords } from "$lib/field/functions";
  import { isPassword, type AskedSetting } from "$lib/flashing";
  import { openDevice } from "$lib/open-device.svelte";
  import { ago } from "$lib/time-zones";
  import type { TrySettings } from "$lib/try-settings.svelte";
  import { locale } from "svelte-i18n";
  /** Other settings for a device that is out there, such as the WiFi of its site. */
  let { settings, open = $bindable(false) }: { settings: TrySettings; open?: boolean } =
    $props();
  const id = $props.id();
  const device = openDevice();
  let busy = $state(false);
  let problem = $state("");
  const some = $derived(!!Object.keys(settings.values).length);

  const hintOf = (row: AskedSetting) => {
    const { own } = row;
    if (own && !own.unreadable) {
      const values = { name: own.by, ago: ago(own.at, $clock, $locale ?? undefined) };
      return own.secret
        ? $_t("One is saved for this device, by {name}, {ago}. Nobody can read it. Write another to replace it.", { values })
        : $_t("Only for this device, by {name}, {ago}.", { values });
    }
    return isPassword(row)
      ? $_t("What you write here is kept encrypted, and nobody can read it again.")
      : "";
  };
  const send = async () => {
    busy = true;
    problem = "";
    try {
      device.know(await settings.send());
      open = false;
    } catch (error) {
      console.error("Error sending new settings:", error);
      problem = whyNot(error, t("It was not sent. Try again in a moment."));
    }
    busy = false;
  };
</script>

<Drawer
  bind:open
  title={$_t("Change settings of {name}", { values: { name: device.device.name } })}
>
  <form
    {id}
    class="grid gap-5"
    onsubmit={(event) => {
      event.preventDefault();
      send();
    }}
  >
    <p class="text-muted">
      {$_t("The device tries these. When it can't get online with them, it goes back by itself to what it has now. One that is offline gets them when it is back.")}
    </p>
    {#each settings.rows as row (row.key)}
      <div>
        {#if settings.back.includes(row.key)}
          <p class="text-[13px]/[18px] text-muted">{nameInWords(row.key)}</p>
          <p class="mt-1.5">{$_t("Goes back to what the profile says.")}</p>
          <Button
            kind="text"
            disabled={busy}
            onclick={() => (settings.back = settings.back.filter((key) => key !== row.key))}
            >{$_t("Keep its own")}<span class="sr-only">&nbsp;{nameInWords(row.key)}</span
            ></Button
          >
        {:else}
          <SettingField {row} hint={hintOf(row)} disabled={busy} />
          {#if row.own}
            <Button
              kind="text"
              disabled={busy}
              onclick={() => (settings.back = [...settings.back, row.key])}
              >{$_t("Use the profile's")}<span class="sr-only"
                >&nbsp;{nameInWords(row.key)}</span
              ></Button
            >
          {/if}
        {/if}
      </div>
    {/each}
    {#if !settings.can}
      <Message kind="warning" title={$_t("This can't be sent yet")}>
        {$_t("This Hyphen can't keep them safely yet. Its ENV_SECRET_KEY needs exactly 32 characters.")}
      </Message>
    {/if}
    {#if problem}
      <Message kind="problem" title={$_t("It was not sent")}>{problem}</Message>
    {/if}
  </form>
  {#snippet footer()}
    <Button disabled={busy} onclick={() => (open = false)}>{$_t("Cancel")}</Button>
    <Button kind="main" type="submit" form={id} {busy} disabled={!some || !settings.can}
      >{$_t("Let the device try them")}</Button
    >
  {/snippet}
</Drawer>
