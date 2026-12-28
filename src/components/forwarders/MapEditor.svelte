<script lang="ts">
  import EditorPage from "$components/fleet/EditorPage.svelte";
  import Pairs from "$components/fleet/Pairs.svelte";
  import { Field, Panel } from "$components/ui";
  import {
    _t,
    ForwardMapModel,
    type IForwarderTemplate,
    type IForwardMap,
    type LatestReading,
  } from "$lib";
  import { valuesIn } from "$lib/highlights";
  import { objectOf, rowsOf, twiceIn } from "$lib/profiles";
  /** Which name of a device becomes which name in another system. */
  let {
    map,
    templates,
    latest,
    again,
  }: {
    map?: IForwardMap;
    /** Those that use it. */
    templates: IForwarderTemplate[];
    /** Devices with a message, to show what it makes of it. */
    latest: LatestReading[];
    again: () => Promise<void>;
  } = $props();
  let name = $state(map?.name ?? "");
  let description = $state(map?.description ?? "");
  let rows = $state(map ? rowsOf(map.values) : [{ key: "", text: "" }]);

  const sentBy = (one?: LatestReading) => valuesIn(one?.message?.content);
  const fits = (one: LatestReading) =>
    [...sentBy(one).keys()].filter((key) => map && key in map.values).length;
  // The device that has most of these names.
  let device = $state(
    String([...latest].sort((a, b) => fits(b) - fits(a))[0]?.device.id ?? ""),
  );
  const names = $derived(objectOf(rows) as Record<string, string>);
  const made = $derived(
    Object.fromEntries(
      [...sentBy(latest.find((one) => one.device.id === device))].map(
        ([key, value]) => [names[key] || key, value],
      ),
    ),
  );
  const values = (): Partial<IForwardMap> => ({
    name: name.trim(),
    description: description.trim(),
    values: objectOf($state.snapshot(rows)) as Record<string, string>,
  });
</script>

<EditorPage
  api={new ForwardMapModel()}
  record={map}
  title={$_t("Create a forward map")}
  about={$_t("A value that isn't in the list keeps its name.")}
  back={{ href: "/admin/forwarders/forwardmaps", label: $_t("Forward maps") }}
  {values}
  {again}
  blocked={!rows.length || !!twiceIn(rows).length}
  deleting={templates.length
    ? undefined
    : $_t("No template uses it, so nothing that is forwarded changes.")}
>
  {#snippet main()}
    <Panel title={$_t("Names")}>
      <Pairs
        bind:rows
        names={$_t("Name from the device")}
        values={$_t("Name when forwarded")}
        add={$_t("Add a reading")}
        required
      />
    </Panel>
    <Panel title={$_t("What it is")}>
      <div class="grid gap-5">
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
        <Field label={$_t("Description")}>
          {#snippet children(attributes)}
            <textarea
              {...attributes}
              class="control"
              rows="2"
              bind:value={description}
            ></textarea>
          {/snippet}
        </Field>
      </div>
    </Panel>
  {/snippet}
  {#snippet side()}
    <Panel title={$_t("Forwarded message")}>
      {#snippet aside()}
        <span class="text-[13px]/5 text-muted"
          >{$_t("Updates as you type")}</span
        >
      {/snippet}
      {#if latest.length}
        <div class="grid gap-3">
          <select
            class="control"
            aria-label={$_t("With the last message of")}
            bind:value={device}
          >
            {#each latest as one (one.device.id)}
              <option value={one.device.id}>{one.device.name}</option>
            {/each}
          </select>
          <pre
            class="max-h-[420px] overflow-auto text-[13px]/5 break-words whitespace-pre-wrap"
            data-scroll>{JSON.stringify(made, null, 2)}</pre>
        </div>
      {:else}
        <p class="text-muted">
          {$_t("It shows here once a device has sent something.")}
        </p>
      {/if}
    </Panel>
    <Panel title={$_t("Used by")}>
      {#if templates.length}
        <ul class="grid gap-1.5">
          {#each templates as one (one.id)}
            <li>
              <a class="link" href="/admin/forwarders/templates/{one.id}"
                >{one.name}</a
              >
            </li>
          {/each}
        </ul>
      {:else}
        <p class="text-muted">{$_t("No template uses it")}</p>
      {/if}
    </Panel>
  {/snippet}
</EditorPage>
