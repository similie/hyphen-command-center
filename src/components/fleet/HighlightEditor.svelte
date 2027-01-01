<script lang="ts">
  import { goto } from "$app/navigation";
  import { Toast } from "$components";
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import { Button, Field, Panel, Switch } from "$components/ui";
  import { Columns, Page } from "$layouts";
  import {
    _t,
    HighlightModel,
    siteUser,
    t,
    UserRoles,
    type HighlightDisplay,
    type HighlightSource,
    type IHighlight,
    type ISensor,
  } from "$lib";
  import { Editing } from "$lib/editing.svelte";
  import { Examples } from "$lib/examples.svelte";
  import { choicesFrom, USUAL_NO_READING } from "$lib/highlights";
  import { DeviceProfileStore } from "$lib/stores/deviceProfiles";
  import { sourceName } from "$lib/words";
  import EditProblem from "./EditProblem.svelte";
  import HighlightPreview from "./HighlightPreview.svelte";
  import ReadingValue from "./ReadingValue.svelte";
  import SourceFields, {
    placeOf,
    toDraft,
    toSource,
    type SourceDraft,
  } from "./SourceFields.svelte";

  let {
    highlight,
    sensors,
    extra,
    again,
  }: {
    /** Nothing for a new one. */
    highlight?: IHighlight;
    sensors: ISensor[];
    /** A source to add to it, when another page sent someone here. */
    extra?: HighlightSource;
    again: () => Promise<void>;
  } = $props();

  const id = $props.id();
  const editable = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.USER_MANAGER,
  );
  const editing = new Editing(new HighlightModel(), highlight);
  const examples = new Examples();

  let rows = 0;
  const empty = (): SourceDraft =>
    toDraft(rows++, { key: "", noReading: [Number(USUAL_NO_READING)] });
  let name = $state(highlight?.name ?? "");
  let unit = $state(highlight?.unit ?? "");
  let decimals = $state(highlight?.decimals ?? 1);
  let show = $state<HighlightDisplay>(highlight?.show ?? "line");
  /** Until somebody picks one, bars are added up. */
  let pickedOverTime = $state(highlight?.overTime);
  const overTime = $derived(
    pickedOverTime ?? (show === "bar" ? "total" : "average"),
  );
  let onMap = $state(highlight?.onMap ?? false);
  let sources = $state<SourceDraft[]>([
    ...(highlight?.sources ?? []).map((source) => toDraft(rows++, source)),
    ...(extra ? [toDraft(rows++, extra)] : []),
  ]);
  if (!highlight && !sources.length) sources.push(empty());
  let asking = $state(false);
  let leaving = $state(false);

  $effect(() => {
    for (const { from } of sources) examples.read(from);
  });

  const placed = $derived(sources.map((s) => `${s.from} ${s.key.trim()}`));
  const twice = (i: number) =>
    !!sources[i].from &&
    !!sources[i].key.trim() &&
    placed.indexOf(placed[i]) !== i;
  const choicesOf = ({ from }: SourceDraft) => {
    const found = examples.of(from);
    return found && choicesFrom(found, placeOf({ from }).sensor);
  };

  /** What each source makes of the last message, as it is typed now. */
  const shown = $derived(
    sources.flatMap((draft) => {
      const source = toSource(draft);
      if (!draft.from || !source.key) return [];
      const only = {
        id: highlight?.id ?? "new",
        name: name.trim() || $_t("New highlight"),
        unit: unit.trim(),
        decimals: Math.min(10, Math.max(0, Math.round(decimals) || 0)),
        show,
        overTime,
        onMap,
        position: 0,
        sources: [source],
      } as IHighlight;
      const found = examples.shown(draft.from, only);
      return [{ draft, source, highlight: only, ...found }];
    }),
  );
  const example = $derived.by(() => {
    const seen = shown.filter((s) => s.one && s.reading);
    const best = seen.find((s) => s.reading!.state === "ok") ?? seen[0];
    return best?.one && best.reading
      ? { highlight: best.highlight, one: best.one, reading: best.reading }
      : undefined;
  });

  const save = async (evenSo = false) => {
    const saved = await editing.save(
      {
        name: name.trim(),
        unit: unit.trim(),
        decimals,
        show,
        overTime,
        onMap,
        sources: sources.map(toSource),
      },
      evenSo,
    );
    if (!saved) return;
    // Until the page has read it again, something typed now would be lost.
    leaving = true;
    if (highlight && !extra) await again();
    else await goto(highlight ? "/highlights" : `/highlights/${saved.id}`);
    leaving = false;
    Toast.success(t("{name} was saved", { values: { name: saved.name } }), 5000);
  };
  const remove = async () => {
    if (!(await editing.remove())) return;
    Toast.success(
      t("{name} was deleted", { values: { name: highlight!.name } }),
      5000,
    );
    goto("/highlights");
  };
</script>

<Page
  title={highlight?.name ?? $_t("Create a highlight")}
  back={{ href: "/highlights", label: $_t("Highlights") }}
>
  {#snippet lead()}
    {$_t(
      "Say what it is, then where it comes from. One highlight can come from many kinds of devices, each with its own parameter.",
    )}
  {/snippet}
  {#snippet actions()}
    {#if editable}
      {#if highlight}
        <Button
          kind="destructive"
          disabled={editing.busy}
          onclick={() => (asking = true)}>{$_t("Delete")}</Button
        >
      {/if}
      <Button
        kind="main"
        type="submit"
        form={id}
        busy={editing.busy || leaving}
        disabled={sources.some((_, i) => twice(i))}
        >{$_t("Save highlight")}</Button
      >
    {/if}
  {/snippet}

  <form
    {id}
    onsubmit={(event) => {
      event.preventDefault();
      save();
    }}
  >
    {#if editing.clash || editing.problem}
      <div class="mb-5"><EditProblem {editing} onsave={() => save(true)} /></div>
    {/if}
    <Columns>
      {#snippet main()}
        <Panel title={$_t("What it is")}>
          <div class="grid items-start gap-4 min-[620px]:grid-cols-2">
            <Field label={$_t("Name")}>
              {#snippet children(attributes)}
                <input
                  {...attributes}
                  class="control"
                  required
                  maxlength="100"
                  disabled={!editable || leaving}
                  bind:value={name}
                />
              {/snippet}
            </Field>
            <Field label={$_t("Unit")}>
              {#snippet children(attributes)}
                <input
                  {...attributes}
                  class="control"
                  maxlength="20"
                  disabled={!editable || leaving}
                  bind:value={unit}
                />
              {/snippet}
            </Field>
            <Field label={$_t("Show as")}>
              {#snippet children(attributes)}
                <select
                  {...attributes}
                  class="control"
                  disabled={!editable || leaving}
                  bind:value={show}
                >
                  <option value="line">{$_t("Line chart")}</option>
                  <option value="bar">{$_t("Bar chart")}</option>
                  <option value="number">{$_t("Number only")}</option>
                </select>
              {/snippet}
            </Field>
            {#if show !== "number"}
              <Field
                label={$_t("Over days and months")}
                hint={overTime === "total"
                  ? $_t("Added up, such as the rain of a day.")
                  : $_t("The average, with the lowest and the highest.")}
              >
                {#snippet children(attributes)}
                  <select
                    {...attributes}
                    class="control"
                    disabled={!editable || leaving}
                    bind:value={() => overTime, (value) => (pickedOverTime = value)}
                  >
                    <option value="average">{$_t("Average")}</option>
                    <option value="total">{$_t("Total")}</option>
                  </select>
                {/snippet}
              </Field>
            {/if}
            <Field label={$_t("Digits after the decimal point")}>
              {#snippet children(attributes)}
                <input
                  {...attributes}
                  class="control"
                  type="number"
                  min="0"
                  max="10"
                  step="1"
                  required
                  disabled={!editable || leaving}
                  bind:value={decimals}
                />
              {/snippet}
            </Field>
          </div>
          <div class="mt-4 border-t border-hairline pt-2">
            <Switch
              label={$_t("Offer as a map layer")}
              hint={$_t(
                "The map then estimates it between devices. That works for weather, and not for a battery.",
              )}
              disabled={!editable || leaving}
              bind:checked={onMap}
            />
          </div>
        </Panel>
        <Panel title={$_t("Where it comes from")} flush>
          {#if sources.length}
            <ul class="divide-y divide-hairline">
              {#each sources as source, i (source.row)}
                <SourceFields
                  bind:draft={sources[i]}
                  profiles={$DeviceProfileStore as { id: string; name: string }[]}
                  sensors={sensors as { id: string; name: string }[]}
                  choices={choicesOf(source)}
                  twice={twice(i)}
                  editable={editable && !leaving}
                  onremove={() => sources.splice(i, 1)}
                />
              {/each}
            </ul>
          {:else}
            <p class="px-3.5 py-4 text-muted">
              {$_t("It has no source yet, so it shows nothing.")}
            </p>
          {/if}
          {#if editable}
            <div class="border-t border-hairline p-3.5">
              <Button onclick={() => sources.push(empty())}
                >{$_t("Add a source")}</Button
              >
            </div>
          {/if}
        </Panel>
      {/snippet}

      {#snippet side()}
        <HighlightPreview {examples} {example} />
        {#if shown.length}
          <Panel title={$_t("From message to screen")} flush>
            <ul class="divide-y divide-hairline">
              {#each shown as { draft, source, one, reading } (draft.row)}
                <li class="grid grid-cols-2 gap-3 px-3.5 py-3 text-sm">
                  <div class="min-w-0">
                    <code class="break-words">{reading?.parameter ?? source.key}</code>
                    <p class="text-[13px]/5 break-words text-muted">
                      {#if reading && reading.state !== "missing"}
                        {String(reading.raw)}
                      {:else}
                        {sourceName(source, $DeviceProfileStore, sensors)}
                      {/if}
                    </p>
                  </div>
                  <div class="min-w-0">
                    {#if one && reading}
                      <p class="font-medium"><ReadingValue {reading} asSet /></p>
                      <p class="text-[13px]/5 text-muted">{one.device.name}</p>
                    {:else}
                      <p class="text-muted">{$_t("Nothing sent yet")}</p>
                    {/if}
                  </div>
                </li>
              {/each}
            </ul>
          </Panel>
        {/if}
      {/snippet}
    </Columns>
  </form>
</Page>

{#if highlight}
  <DestroyModelModal
    bind:open={asking}
    onDestroy={remove}
    title={$_t("Delete {name}?", { values: { name: highlight.name } })}
    body={$_t(
      "Devices no longer show it. Their messages stay stored and are forwarded as before.",
    )}
    btnText="Delete highlight"
  />
{/if}
