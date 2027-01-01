<script lang="ts">
  import { Button, Field, Message } from "$components/ui";
  import { _t, siteUser, UserRoles } from "$lib";
  import type { FinishedFirmware } from "$lib/finished.svelte";
  import { megabytes } from "$lib/firmware";
  import { locale } from "svelte-i18n";
  /** Which version of the finished firmware goes onto the board. */
  let {
    finished,
    disabled = false,
  }: { finished: FinishedFirmware; disabled?: boolean } = $props();
</script>

{#if finished.step === "failed"}
  <Message kind="problem" title={$_t("The finished firmware did not load")}>
    {$_t("Nothing was changed. Try again in a moment.")}
    {#snippet actions()}
      <Button onclick={finished.read}>{$_t("Try again")}</Button>
    {/snippet}
  </Message>
{:else if finished.step === "reading"}
  <p class="text-muted" role="status">{$_t("Loading")}</p>
{:else if !finished.versions.length}
  <Message kind="warning" title={$_t("There is no finished firmware for this board yet")}>
    {$_t("Hyphen looks for new versions once a day. A file can be loaded by hand too.")}
    {#snippet actions()}
      {#if ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.USER_MANAGER}
        <Button href="/admin/devices/finished">{$_t("Show finished firmware")}</Button>
      {/if}
    {/snippet}
  </Message>
{:else}
  <Field
    label={$_t("Version")}
    hint={finished.now
      ? $_t("The device runs {version} now.", { values: { version: finished.now } })
      : ""}
  >
    {#snippet children(attributes)}
      <select {...attributes} class="control" {disabled} bind:value={finished.chosen}>
        {#each finished.versions as one (one.id)}
          <option value={one.id}
            >{one.software} {one.version}, {megabytes(one.size, $locale ?? undefined)}</option
          >
        {/each}
      </select>
    {/snippet}
  </Field>
{/if}
