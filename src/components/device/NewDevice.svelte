<script lang="ts">
  import { goto } from "$app/navigation";
  import { Toast } from "$components/toasts";
  import { Button, Drawer, Field, Message } from "$components/ui";
  import { _t, DeviceModel, SiteModel, t, type IDevice, type ISite } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { DeviceProfileStore } from "$lib/stores/deviceProfiles";
  import ElevationField from "./ElevationField.svelte";
  /** A name and a board are enough. The rest can come later. */
  let { open = $bindable(false) }: { open?: boolean } = $props();
  const id = $props.id();
  const empty = () => ({
    name: "",
    identity: "",
    profile: "",
    site: "",
    lat: null as number | null,
    lng: null as number | null,
    elevation: null as number | null,
    notes: "",
  });
  let form = $state(empty());
  let sites = $state<ISite[]>([]);
  let busy = $state(false);
  let problem = $state("");
  let taken = $state(false);
  const placed = $derived(form.lat != null || form.lng != null);

  $effect(() => {
    if (!open) return;
    form = empty();
    problem = "";
    taken = false;
    new SiteModel()
      .all()
      .then((found) => (sites = found))
      .catch((error) => console.error("Error loading the sites:", error));
  });

  const create = async () => {
    busy = true;
    problem = "";
    const { identity, site, notes, ...rest } = $state.snapshot(form);
    const api = new DeviceModel();
    try {
      taken =
        !!identity.trim() &&
        !!(await api.find({ identity: identity.trim() }).fetchOne());
      if (taken) return;
      const device = await api.create({
        ...rest,
        name: rest.name.trim(),
        ...(identity.trim() && { identity: identity.trim() }),
        ...(site && { site }),
        ...(notes.trim() && { notes: notes.trim() }),
      } as Partial<IDevice>);
      if (!device?.id) throw new Error("No device came back");
      Toast.success(t("{name} was created", { values: { name: device.name } }), 5000);
      open = false;
      await goto(`/devices/${device.id}`);
    } catch (error) {
      console.error("Error creating a device:", error);
      problem = whyNot(error, t("Try again in a moment."));
    } finally {
      busy = false;
    }
  };
</script>

<Drawer bind:open keep title={$_t("Create a device")}>
  <form
    {id}
    class="grid gap-5"
    onsubmit={(event) => {
      event.preventDefault();
      create();
    }}
  >
    <Field label={$_t("Name")}>
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control"
          required
          maxlength="100"
          autocomplete="off"
          bind:value={form.name}
        />
      {/snippet}
    </Field>
    <Field
      label={$_t("Identity")}
      hint={$_t("The name it uses itself. Leave it empty to generate one.")}
      error={taken ? $_t("A device with this identity is already here.") : ""}
    >
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control"
          pattern="[A-Za-z0-9_\-]+"
          title={$_t("Letters, numbers, - and _")}
          autocomplete="off"
          spellcheck="false"
          bind:value={form.identity}
        />
      {/snippet}
    </Field>
    <Field
      label={$_t("Device profile")}
      hint={$_t("The hardware and firmware of a kind of device.")}
    >
      {#snippet children(attributes)}
        <select {...attributes} class="control" required bind:value={form.profile}>
          <option value="" disabled>{$_t("Choose a profile")}</option>
          {#each $DeviceProfileStore as one (one.id)}
            <option value={one.id}>{one.name}</option>
          {/each}
        </select>
      {/snippet}
    </Field>
    <Field
      label={$_t("Site")}
      hint={$_t("It also says in which time zone the device is.")}
    >
      {#snippet children(attributes)}
        <select {...attributes} class="control" bind:value={form.site}>
          <option value="">{$_t("No site")}</option>
          {#each sites as one (one.id)}
            <option value={one.id}>{one.name}</option>
          {/each}
        </select>
      {/snippet}
    </Field>
    <div class="grid items-start gap-5 min-[480px]:grid-cols-2">
      {#each [{ key: "lat", label: "Latitude", most: 90 }, { key: "lng", label: "Longitude", most: 180 }] as const as one (one.key)}
        <Field label={$_t(one.label)}>
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control"
              type="number"
              step="any"
              min={-one.most}
              max={one.most}
              required={placed}
              bind:value={form[one.key]}
            />
          {/snippet}
        </Field>
      {/each}
    </div>
    <ElevationField bind:value={form.elevation} />
    <Field label={$_t("Notes")}>
      {#snippet children(attributes)}
        <textarea {...attributes} class="control" rows="3" bind:value={form.notes}
        ></textarea>
      {/snippet}
    </Field>
    {#if problem}
      <Message kind="problem" title={$_t("The device was not created")}>
        {problem}
      </Message>
    {/if}
  </form>
  {#snippet footer()}
    <Button onclick={() => (open = false)}>{$_t("Cancel")}</Button>
    <Button kind="main" type="submit" form={id} {busy}>{$_t("Create device")}</Button>
  {/snippet}
</Drawer>
