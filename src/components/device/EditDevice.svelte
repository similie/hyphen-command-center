<script lang="ts">
  import SaveDevice, {
    type DeviceChanges,
  } from "$components/models/current/devices/SaveDevice.svelte";
  import { Toast } from "$components/toasts";
  import { Button, Drawer, Field, Message } from "$components/ui";
  import { _t, changesTo, t } from "$lib";
  import { openDevice } from "$lib/open-device.svelte";
  import { DeviceProfileStore } from "$lib/stores/deviceProfiles";
  import ElevationField from "./ElevationField.svelte";
  /** What people know about a device. The device hears about its clock. */
  let { onclose }: { onclose: () => void } = $props();
  const id = $props.id();
  const open = openDevice();
  // As it was when the form opened: the page can read it again meanwhile.
  const device = { ...open.device };
  let saver = $state<SaveDevice>();
  let busy = $state(false);
  let failed = $state(false);

  let name = $state(device.name ?? "");
  let profile = $state(device.profile ?? "");
  let site = $state(device.site ?? "");
  let lat = $state<number | null | undefined>(device.lat);
  let lng = $state<number | null | undefined>(device.lng);
  let elevation = $state<number | null | undefined>(device.elevation);
  let tzOffsetHours = $state<number | null>(device.tzOffsetHours);
  let notes = $state(device.notes ?? "");
  const placed = $derived(lat != null || lng != null);

  const save = async () => {
    const changes = changesTo(device, {
      name: name.trim(),
      profile: profile || null,
      site: site || null,
      lat: lat ?? null,
      lng: lng ?? null,
      elevation: elevation ?? null,
      tzOffsetHours: tzOffsetHours ?? device.tzOffsetHours,
      notes: notes.trim(),
    } as any) as DeviceChanges;
    // Half of a place is nowhere.
    if ("lat" in changes || "lng" in changes)
      Object.assign(changes, { lat: lat ?? null, lng: lng ?? null });
    if (!Object.keys(changes).length) return onclose();
    busy = true;
    failed = false;
    try {
      if (!(await saver?.save(changes))) return;
      await open.load();
      Toast.success(t("{name} was saved", { values: { name: name.trim() } }), 5000);
      onclose();
    } catch (error) {
      console.error("Error saving a device:", error);
      failed = true;
    } finally {
      busy = false;
    }
  };
</script>

<SaveDevice bind:this={saver} {device} sites={open.sites} />

<Drawer open title={$_t("Edit device")} {onclose}>
  <form
    {id}
    class="grid gap-5"
    onsubmit={(event) => {
      event.preventDefault();
      save();
    }}
  >
    <Field label={$_t("Name")}>
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control"
          required
          maxlength="100"
          bind:value={name}
        />
      {/snippet}
    </Field>
    <Field
      label={$_t("Device profile")}
      hint={$_t("The hardware and firmware of a kind of device.")}
    >
      {#snippet children(attributes)}
        <select {...attributes} class="control" bind:value={profile}>
          <option value="">{$_t("No profile")}</option>
          {#each $DeviceProfileStore as one (one.id)}
            <option value={one.id}>{one.name}</option>
          {/each}
        </select>
      {/snippet}
    </Field>
    <Field label={$_t("Site")}>
      {#snippet children(attributes)}
        <select {...attributes} class="control" bind:value={site}>
          <option value="">{$_t("No site")}</option>
          {#each open.sites as one (one.id)}
            <option value={one.id}>{one.name}</option>
          {/each}
        </select>
      {/snippet}
    </Field>
    <div class="grid items-start gap-5 min-[480px]:grid-cols-2">
      <Field label={$_t("Latitude")}>
        {#snippet children(attributes)}
          <input
            {...attributes}
            class="control"
            type="number"
            step="any"
            min="-90"
            max="90"
            required={placed}
            bind:value={lat}
          />
        {/snippet}
      </Field>
      <Field label={$_t("Longitude")}>
        {#snippet children(attributes)}
          <input
            {...attributes}
            class="control"
            type="number"
            step="any"
            min="-180"
            max="180"
            required={placed}
            bind:value={lng}
          />
        {/snippet}
      </Field>
    </div>
    <ElevationField bind:value={elevation} />
    <Field
      label={$_t("Clock of the device, hours from UTC")}
      hint={Number.isInteger(tzOffsetHours ?? 0)
        ? $_t("When you change it, the device is told too.")
        : $_t("The device is told too. Before HyphenOS 0.1.6 it only keeps the whole hours.")}
    >
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control"
          type="number"
          step="0.25"
          min="-12"
          max="14"
          bind:value={tzOffsetHours}
        />
      {/snippet}
    </Field>
    <Field label={$_t("Notes")}>
      {#snippet children(attributes)}
        <textarea {...attributes} class="control" rows="4" bind:value={notes}
        ></textarea>
      {/snippet}
    </Field>
    {#if failed}
      <Message kind="problem" title={$_t("This was not saved")}>
        {$_t("The device is not affected. Try again in a moment.")}
      </Message>
    {/if}
  </form>
  {#snippet footer()}
    <Button onclick={onclose}>{$_t("Cancel")}</Button>
    <Button
      kind="main"
      type="submit"
      form={id}
      {busy}
      disabled={!name.trim()}>{$_t("Save device")}</Button
    >
  {/snippet}
</Drawer>
