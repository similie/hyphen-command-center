<script lang="ts">
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import { page } from "$app/state";
  import { Toast } from "$components/toasts";
  import { Button, Panel } from "$components/ui";
  import {
    _t,
    clock,
    copyToClipboard,
    DeviceCertificate,
    DeviceModel,
    isAdminUser,
    siteUser,
    t,
  } from "$lib";
  import { openDevice } from "$lib/open-device.svelte";
  import { inDegrees, isPlaced } from "$lib/places";
  import { offsetIn } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  import DeviceLabel from "./DeviceLabel.svelte";
  import EditDevice from "./EditDevice.svelte";
  /** What people know about this device. */
  const open = openDevice();
  // The steps for a first device lead straight to setting its place.
  let editing = $state(
    open.manages && page.url.searchParams.get("open") === "details",
  );
  let labelling = $state(false);
  let asking = $state(false);
  let busy = $state(false);
  const device = $derived(open.device);
  const day = (stamp: unknown) =>
    new Intl.DateTimeFormat($locale ?? undefined, {
      dateStyle: "medium",
      timeZone: open.shownZone,
    }).format(new Date(stamp as string));

  const download = async () => {
    busy = true;
    try {
      await new DeviceCertificate().download(device.identity);
    } catch (error) {
      console.error("Error downloading a certificate:", error);
      Toast.error(t("The certificate did not download. Try again in a moment."));
    }
    busy = false;
  };
  const renew = async () => {
    busy = true;
    try {
      await new DeviceModel().invalidateCertificate(device.id as string);
      Toast.success(
        t("The certificate was renewed. Flash the device to bring it back."),
        8000,
      );
    } catch (error) {
      console.error("Error renewing a certificate:", error);
      Toast.error(t("The certificate was not renewed. The device still works."));
    }
    busy = false;
  };
</script>

{#snippet fact(label: string, value: string)}
  <div class="min-w-0">
    <dt class="text-[13px]/5 text-muted">{label}</dt>
    <dd class="font-medium break-words">{value}</dd>
  </div>
{/snippet}

<Panel title={$_t("Details")}>
  {#snippet aside()}
    {#if open.manages}
      <Button kind="text" onclick={() => (editing = true)}>{$_t("Edit")}</Button>
    {/if}
  {/snippet}
  <dl class="grid grid-cols-2 gap-4">
    <div class="min-w-0">
      <dt class="text-[13px]/5 text-muted">{$_t("Identity")}</dt>
      <dd>
        <button
          type="button"
          class="link text-left font-mono text-sm break-all"
          title={$_t("Copy")}
          onclick={() =>
            copyToClipboard(device.identity, () =>
              Toast.success(t("Copied"), 3000),
            )}>{device.identity}</button
        >
      </dd>
    </div>
    {@render fact(
      $_t("Location"),
      isPlaced(device) ? inDegrees(device) : $_t("Not set"),
    )}
    {@render fact($_t("Profile"), open.profile?.name ?? $_t("Not set"))}
    {@render fact($_t("Time zone"), offsetIn(open.zone, $clock))}
    {@render fact($_t("Created"), day(device.createdAt))}
  </dl>
  <p class="mt-4 whitespace-pre-line {device.notes ? '' : 'text-muted'}">
    {device.notes || $_t("No notes yet.")}
  </p>
  <div class="mt-3 flex flex-wrap gap-x-5">
    <Button kind="text" onclick={() => (labelling = true)}
      >{$_t("Print a label")}</Button
    >
    {#if $siteUser && isAdminUser($siteUser)}
      <Button kind="text" {busy} onclick={download}
        >{$_t("Download certificate")}</Button
      >
    {/if}
    {#if open.manages}
      <Button kind="text" {busy} onclick={() => (asking = true)}
        >{$_t("Renew certificate")}</Button
      >
    {/if}
  </div>
</Panel>

{#if editing}<EditDevice onclose={() => (editing = false)} />{/if}
<DeviceLabel bind:open={labelling} {device} profile={open.profile?.name} />
<DestroyModelModal
  bind:open={asking}
  onDestroy={renew}
  title={$_t("Renew the certificate?")}
  body={$_t(
    "The device can't connect any more until somebody flashes it with the new certificate. Do this when it was stolen, or when you have it with you.",
  )}
  btnText="Renew certificate"
/>
