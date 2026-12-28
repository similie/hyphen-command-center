<script lang="ts">
  import { Button, Drawer, Field } from "$components/ui";
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import { _t, SiteModel, type ISite } from "$lib";
  import { Editing } from "$lib/editing.svelte";
  import { ownTimeZone, timeZones } from "$lib/time-zones";
  import { untrack } from "svelte";
  import EditProblem from "./EditProblem.svelte";
  /** Creates a site, or changes one. */
  let {
    open = $bindable(false),
    site,
    devices = 0,
    onsaved,
    onremoved,
  }: {
    open?: boolean;
    site?: ISite;
    /** How many devices are in it. */
    devices?: number;
    onsaved: (site: ISite) => unknown;
    onremoved?: () => unknown;
  } = $props();

  const id = $props.id();
  let editing = $state.raw(new Editing(new SiteModel()));
  let name = $state("");
  let timezone = $state("");
  let notes = $state("");
  let asking = $state(false);
  const regions = $derived(timeZones(site?.timezone));

  $effect(() => {
    if (!open) return;
    // Only when it opens: the page can read the site again while someone types.
    untrack(() => {
      editing = new Editing(new SiteModel(), site);
      name = site?.name ?? "";
      timezone = site?.timezone ?? ownTimeZone();
      notes = site?.notes ?? "";
    });
  });

  const save = async (evenSo = false) => {
    const values = {
      name: name.trim(),
      timezone,
      notes: notes.trim() || null,
    };
    const saved = await editing.save(values, evenSo);
    if (!saved) return;
    open = false;
    onsaved(saved);
  };
  const remove = async () => {
    if (!(await editing.remove())) return;
    open = false;
    onremoved?.();
  };
</script>

<Drawer bind:open title={site ? $_t("Edit site") : $_t("Create a site")}>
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
      label={$_t("Time zone")}
      hint={$_t("The site page shows the local time.")}
    >
      {#snippet children(attributes)}
        <select {...attributes} class="control" required bind:value={timezone}>
          {#each regions as { region, zones } (region)}
            <optgroup label={region}>
              {#each zones as { zone, place } (zone)}
                <option value={zone}>{place}</option>
              {/each}
            </optgroup>
          {/each}
        </select>
      {/snippet}
    </Field>
    <Field label={$_t("Notes")}>
      {#snippet children(attributes)}
        <textarea
          {...attributes}
          class="control"
          rows="4"
          maxlength="5000"
          bind:value={notes}
        ></textarea>
      {/snippet}
    </Field>
    <EditProblem {editing} onsave={() => save(true)} />
  </form>
  {#snippet footer()}
    {#if site}
      <Button
        kind="destructive"
        class="mr-auto"
        disabled={editing.busy}
        onclick={() => (asking = true)}>{$_t("Delete site")}</Button
      >
    {/if}
    <Button onclick={() => (open = false)}>{$_t("Cancel")}</Button>
    <Button
      kind="main"
      type="submit"
      form={id}
      busy={editing.busy}
      disabled={!name.trim()}
      >{site ? $_t("Save site") : $_t("Create site")}</Button
    >
  {/snippet}
</Drawer>

<DestroyModelModal
  bind:open={asking}
  onDestroy={remove}
  title={$_t("Delete {name}?", { values: { name: site?.name ?? "" } })}
  body={devices
    ? $_t(
        "{count, plural, one {Its device stays and keeps sending. It will have no site.} other {Its # devices stay and keep sending. They will have no site.}}",
        { values: { count: devices } },
      )
    : $_t("No devices are in it.")}
  btnText="Delete site"
/>
