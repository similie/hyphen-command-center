<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button, Panel, Status } from "$components/ui";
  import {
    _t,
    copyToClipboard,
    isAdminUser,
    PublicPages,
    siteConfig,
    siteUser,
    t,
  } from "$lib";
  import { openDevice } from "$lib/open-device.svelte";
  import { pageAddress, type PageSettings } from "$lib/public-page";
  import { onMount } from "svelte";
  import CodeDialog from "./CodeDialog.svelte";
  import EditPublicPage from "./EditPublicPage.svelte";
  /** Whether people without an account can see this device, and how they get there. */
  const open = openDevice();
  let settings = $state.raw<PageSettings>();
  let failed = $state(false);
  let editing = $state(false);
  let printing = $state(false);
  const decides = $derived(!!$siteUser && isAdminUser($siteUser));
  const address = $derived(
    settings?.key ? pageAddress($siteConfig.applicationURL, settings.key) : "",
  );

  const load = async () => {
    failed = false;
    try {
      settings = await new PublicPages().of(String(open.device.id));
    } catch (error) {
      console.error("Error reading the public page:", error);
      failed = true;
    }
  };
  onMount(load);
</script>

<Panel title={$_t("Public page")}>
  {#snippet aside()}
    {#if decides && settings?.key}
      <Button kind="text" onclick={() => (editing = true)}>{$_t("Edit")}</Button>
    {/if}
  {/snippet}
  {#if failed}
    <div class="grid justify-items-start gap-2.5">
      <p class="text-muted">{$_t("The public page did not load.")}</p>
      <Button onclick={load}>{$_t("Try again")}</Button>
    </div>
  {:else if !settings}
    <p class="text-muted">{$_t("Loading")}</p>
  {:else if settings.open}
    <div class="grid gap-2.5">
      <Status wrap kind="online"
        >{$_t("Open for everybody with the link")}</Status
      >
      <a class="link break-all" href={address} target="_blank" rel="noopener"
        >{address}</a
      >
      <div class="flex flex-wrap gap-x-5">
        <Button
          kind="text"
          onclick={() =>
            copyToClipboard(address, () => Toast.success(t("Copied"), 3000))}
          >{$_t("Copy the link")}</Button
        >
        <Button kind="text" onclick={() => (printing = true)}
          >{$_t("Print a code")}</Button
        >
      </div>
    </div>
  {:else}
    <div class="grid justify-items-start gap-3">
      <p class="text-muted">
        {settings.key
          ? $_t("It is closed, and its link opens nothing.")
          : $_t("Only people with an account see this device.")}
        {#if !decides}{$_t("An admin can open a page for everybody.")}{/if}
      </p>
      {#if decides && !settings.key}
        <Button onclick={() => (editing = true)}>{$_t("Make a public page")}</Button>
      {/if}
    </div>
  {/if}
</Panel>

{#if editing && settings}
  <EditPublicPage
    {settings}
    onsave={(kept) => (settings = kept)}
    onclose={() => (editing = false)}
  />
{/if}
{#if settings?.key}
  <CodeDialog
    bind:open={printing}
    title={$_t("Code for the public page")}
    about={$_t("Scanning it opens this page, without signing in:")}
    {address}
    name={settings.title}
  >
    {#snippet lines()}
      <p>{settings?.title}</p>
      <p>{address.replace(/^https?:\/\//, "")}</p>
    {/snippet}
  </CodeDialog>
{/if}
