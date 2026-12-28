<script lang="ts">
  import { InputFormItem, InputItemsRow } from "$components/input";
  import {
    _t,
    copyToClipboard,
    DeviceCertificate,
    DeviceModel,
    isAdminUser,
    siteUser,
    type IDevice,
  } from "$lib";
  import { A, Card, Heading, Input, Label, P, Textarea } from "flowbite-svelte";
  import { SelectDeviceType, Toast } from "$components";
  import {
    BanOutline,
    DownloadOutline,
    EditOutline,
    FloppyDiskOutline,
    RefreshOutline,
  } from "flowbite-svelte-icons";
  import DateFormat from "$components/content/DateFormat.svelte";
  import DeviceQRCode from "./DeviceQRCode.svelte";
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import SaveDevice, { type DeviceChanges } from "./SaveDevice.svelte";

  const api = new DeviceModel();
  const cApi = new DeviceCertificate();
  let { device, editable = false } = $props<{
    device: IDevice;
    editable?: boolean;
  }>();
  let editProps = $state<Record<string, boolean>>({});
  let name = $state(device.name || "");
  let notes = $state(device.notes || "");
  let tz = $state(device.tzOffsetHours || 0);
  let hideDeviceProfile = $state(true);
  let destroyModalOpen = $state(false);
  let rebuildingCertificates = $state(false);
  let profile = $state(device.profile);
  let saver = $state<SaveDevice>();

  /** Closes the field only when it was saved, so nothing typed gets lost. */
  const save = async (changes: DeviceChanges, close: () => void) => {
    const [[field, value]] = Object.entries(changes);
    try {
      if (value === device[field] || (await saver?.save(changes))) close();
    } catch (e) {
      console.error("Error saving device", e);
      Toast.error("Not saved. Try again in a moment.");
    }
  };

  const editName = () => {
    if (!name) {
      return;
    }
    return save({ name }, () => {
      editProps.deviceName = false;
      name = device.name;
    });
  };

  const editProfile = () => {
    if (!profile) {
      return;
    }
    return save({ profile }, () => {
      hideDeviceProfile = true;
      profile = device.profile;
    });
  };

  const editTimezone = () => {
    if (tz === null || tz === undefined) {
      return;
    }
    return save({ tzOffsetHours: tz }, () => {
      editProps.timezone = false;
      tz = device.tzOffsetHours;
    });
  };

  const editNotes = () => {
    if (!notes) {
      return;
    }
    return save({ notes }, () => {
      editProps.deviceNotes = false;
      notes = device.notes;
    });
  };

  const download = () => {
    if (rebuildingCertificates) {
      return;
    }
    cApi.download(device.identity).catch((e) => {
      console.error("Error downloading device certificates", e);
    });
  };

  const copyToClipboardLocal = (textToCopy: string) => {
    copyToClipboard(textToCopy, () => {
      Toast.success("Text copied to clipboard");
    });
  };

  const rebuildCertificates = async () => {
    try {
      rebuildingCertificates = true;
      const result = await api.invalidateCertificate(device.id);
      console.log("Rebuild certificates result:", result);
      Toast.success("Certificate rebuild initiated for " + device.name);
      destroyModalOpen = false;
    } catch (e) {
      console.error("Error rebuilding device certificates", e);
      Toast.error("Error rebuilding device certificates");
    } finally {
      rebuildingCertificates = false;
    }
  };
</script>

{#if !rebuildingCertificates}
  <DestroyModelModal
    bind:open={destroyModalOpen}
    onDestroy={rebuildCertificates}
    title="Rebuild Certificates"
    btnText="Rebuild Certificates"
    body="Are you sure you want to rebuild the certificates for this device? This action will disconnect the device from the network and cannot not be restored without flashing the device with the new certificates. Only perform this action if the device has been stolen or it is physically in your possession."
  />
{/if}

<SaveDevice bind:this={saver} {device} />

<Card
  class="w-full flex flex-col p-6 max-w-full overflow-hidden  space-y-4"
>
  <InputItemsRow>
    <InputFormItem>
      <Heading tag="h5" class="text-primary-600"
        >{$_t("Device Details")}</Heading
      >
    </InputFormItem>
    <InputFormItem>
      {#if editable}
        <div class="flex items-center w-full space-x-2 md:ml-auto">
          {#if $siteUser && isAdminUser($siteUser)}
            <A disabled={rebuildingCertificates} onclick={download}
              ><DownloadOutline /> {$_t("Download Device Certificates")}</A
            >
          {/if}

          <A
            disabled={rebuildingCertificates}
            color="rose"
            onclick={() => (destroyModalOpen = true)}
            ><RefreshOutline
              class={rebuildingCertificates ? "animate-spin" : ""}
            />
          </A>
        </div>
      {/if}
    </InputFormItem>
  </InputItemsRow>
  <InputItemsRow>
    <InputFormItem>
      <Label>{$_t("Device Name")}</Label>

      <div class="flex space-x-2">
        {#if !editProps.deviceName}
          <P>{device.name}</P>
          {#if editable}
            <A onclick={() => (editProps.deviceName = true)}><EditOutline /></A>
          {/if}
        {:else if editable}
          <Input size="sm" type="text" bind:value={name} required />

          <A disabled={!name} onclick={editName}>
            {#if !name}
              <BanOutline />
            {:else}
              <FloppyDiskOutline />
            {/if}
          </A>
        {/if}
      </div>
    </InputFormItem>

    <InputFormItem>
      <Label>{$_t("Device Identity")}</Label>
      <A onclick={() => copyToClipboardLocal(device.identity)}
        >{device.identity}</A
      >
    </InputFormItem>
  </InputItemsRow>

  <InputItemsRow class="space-y-4 md:space-y-0 md:space-x-4">
    <InputFormItem>
      <Label>{$_t("Device Profile")}</Label>
      <InputItemsRow>
        <SelectDeviceType
          bind:value={profile}
          viewOnly={hideDeviceProfile}
        />
        {#if editable}
          {#if hideDeviceProfile}
            <A onclick={() => (hideDeviceProfile = false)}><EditOutline /></A>
          {:else}
            <A disabled={!profile} onclick={editProfile}>
              {#if !profile}
                <BanOutline />
              {:else}
                <FloppyDiskOutline />
              {/if}
            </A>
          {/if}
        {/if}
      </InputItemsRow>
    </InputFormItem>
    <InputFormItem grow>
      <DeviceQRCode {device} />
    </InputFormItem>
  </InputItemsRow>
  <InputItemsRow>
    <InputFormItem>
      <Label>{$_t("Timezone offset hours")}</Label>
      <div class="flex space-x-2">
        {#if !editProps.timezone}
          <P>{device.tzOffsetHours}</P>
          {#if editable}
            <A onclick={() => (editProps.timezone = true)}><EditOutline /></A>
          {/if}
        {:else if editable}
          <Input size="sm" type="number" step="0.5" bind:value={tz} required />

          <A disabled={!tz} onclick={editTimezone}>
            {#if !tz}
              <BanOutline />
            {:else}
              <FloppyDiskOutline />
            {/if}
          </A>
        {/if}
      </div>
    </InputFormItem>
    <InputFormItem><span></span></InputFormItem>
  </InputItemsRow>
  <InputItemsRow>
    <InputFormItem>
      <Label>{$_t("Created On")}</Label>
      <DateFormat stamp={device.createdAt} />
    </InputFormItem>
    <InputFormItem>
      <Label>{$_t("Last Seen")}</Label>
      <DateFormat stamp={device.lastTouched} />
    </InputFormItem>
  </InputItemsRow>
  <InputItemsRow>
    <InputFormItem grow>
      <Label>{$_t("Notes")}</Label>
      <div class="flex space-x-2 w-full items-start">
        {#if !editProps.deviceNotes}
          <P>{device.notes}</P>
          {#if editable}
            <A onclick={() => (editProps.deviceNotes = true)}><EditOutline /></A
            >
          {/if}
        {:else if editable}
          <Textarea divClass="w-full" class="w-full" bind:value={notes}
          ></Textarea>

          <A disabled={!name} onclick={editNotes}>
            <FloppyDiskOutline />
          </A>
        {/if}
      </div></InputFormItem
    >
  </InputItemsRow>
</Card>
