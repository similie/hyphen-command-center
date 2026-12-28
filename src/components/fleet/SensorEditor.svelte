<script lang="ts">
  import { goto } from "$app/navigation";
  import { Toast } from "$components";
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import { Button, Field, Panel } from "$components/ui";
  import { Columns, Page } from "$layouts";
  import {
    _t,
    SensorModel,
    SensorType,
    SensorTypeName,
    siteUser,
    t,
    UserRoles,
    type IHighlight,
    type ISensor,
  } from "$lib";
  import { Editing } from "$lib/editing.svelte";
  import { Examples } from "$lib/examples.svelte";
  import { newest } from "$lib/fleet";
  import {
    plainName,
    readingsOf,
    valuesIn,
    withoutMeaning,
  } from "$lib/highlights";
  import { highlightsFrom } from "$lib/words";
  import EditProblem from "./EditProblem.svelte";
  import ReadingValue from "./ReadingValue.svelte";

  let {
    sensor,
    devices,
    highlights,
    again,
  }: {
    /** Nothing for a new one. */
    sensor?: ISensor;
    devices: number;
    highlights: IHighlight[];
    again: () => Promise<void>;
  } = $props();

  const id = $props.id();
  const editable = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.USER_MANAGER,
  );
  const editing = new Editing(new SensorModel(), sensor);
  const examples = new Examples();
  const from = sensor ? `sensor ${sensor.id}` : "";
  examples.read(from);

  let name = $state(sensor?.name ?? "");
  let identity = $state(sensor?.identity ?? "");
  let sensorType = $state(sensor?.sensorType ?? SensorType.GENERIC);
  let max = $state(sensor?.max ?? 0);
  let pins = $state((sensor?.pins ?? []).join(", "));
  let description = $state(sensor?.description ?? "");
  let asking = $state(false);
  let leaving = $state(false);
  let picked = $state("");
  let target = $state("new");

  const mine = $derived(
    sensor ? highlightsFrom(highlights, "sensor", sensor.id as string) : [],
  );
  const latest = $derived(newest(examples.of(from) ?? []));
  const content = $derived(latest?.message?.content);
  const readings = $derived(
    latest ? readingsOf(latest, highlights, content) : [],
  );
  const keys = $derived(
    latest?.sensors.filter((s) => s.sensor === sensor?.id).map((s) => s.key) ??
      [],
  );
  /** Everything the device sends that has no meaning, for this sensor or another. */
  const unknown = $derived.by(() => {
    if (!latest) return [];
    const values = valuesIn(content);
    const found = new Map(
      withoutMeaning(content, readings).map((sent) => [
        plainName(sent, keys),
        { sent, raw: values.get(sent) },
      ]),
    );
    return [...found].map(([key, one]) => ({ key, ...one }));
  });
  const readingOf = (highlight: IHighlight, key: string) =>
    readings.find(
      (r) =>
        r.highlight === String(highlight.id) &&
        r.id.endsWith(` ${key}`) &&
        keys.includes(r.sensorKey ?? ""),
    );

  const save = async (evenSo = false) => {
    const saved = await editing.save(
      {
        name: name.trim(),
        identity: identity.trim(),
        sensorType,
        max,
        pins: pins
          .split(",")
          .map((pin) => pin.trim())
          .filter(Boolean),
        description: description.trim(),
      },
      evenSo,
    );
    if (!saved) return;
    // Until the page has read it again, something typed now would be lost.
    leaving = true;
    if (sensor) await again();
    else await goto(`/sensors/${saved.id}`);
    leaving = false;
    Toast.success(t("{name} was saved", { values: { name: saved.name } }), 5000);
  };
  const remove = async () => {
    if (!(await editing.remove())) return;
    Toast.success(
      t("{name} was deleted", { values: { name: sensor!.name } }),
      5000,
    );
    goto("/sensors");
  };
</script>

<Page
  title={sensor?.name ?? $_t("Create a sensor")}
  back={{ href: "/sensors", label: $_t("Sensors") }}
>
  {#snippet lead()}
    {#if sensor}
      {$_t(
        "{count, plural, =0 {Not on any device yet.} one {On # device. It can be deleted once no device has it.} other {On # devices. It can be deleted once no device has it.}}",
        { values: { count: devices } },
      )}
    {:else}
      {$_t("Describe it once, then put it on any device.")}
    {/if}
  {/snippet}
  {#snippet actions()}
    {#if editable}
      {#if sensor}
        <Button
          kind="destructive"
          disabled={editing.busy || devices > 0}
          onclick={() => (asking = true)}>{$_t("Delete")}</Button
        >
      {/if}
      <Button kind="main" type="submit" form={id} busy={editing.busy || leaving}
        >{$_t("Save sensor")}</Button
      >
    {/if}
  {/snippet}

  {#if editing.clash || editing.problem}
    <div class="mb-5"><EditProblem {editing} onsave={() => save(true)} /></div>
  {/if}
  <Columns>
    {#snippet main()}
      {#if sensor}
        <Panel title={$_t("What its values mean")} flush>
          {#if mine.length}
            <ul class="divide-y divide-hairline">
              {#each mine as { highlight, source } (`${highlight.id} ${source.key}`)}
                {@const reading = readingOf(highlight, source.key)}
                <li class="item">
                  <div class="min-w-0">
                    <h3>
                      <a href="/highlights/{highlight.id}" class="link"
                        >{source.label ?? highlight.name}</a
                      >
                    </h3>
                    <p class="text-[13px]/5 text-muted">
                      <code>{source.key}</code>{highlight.unit
                        ? `, ${highlight.unit}`
                        : ""}
                    </p>
                  </div>
                  {#if reading}
                    <p class="text-sm font-medium"><ReadingValue {reading} asSet /></p>
                  {/if}
                </li>
              {/each}
            </ul>
          {:else}
            <p class="px-3.5 py-4 text-muted">
              {$_t(
                "Nothing is highlighted yet. Its values are stored and forwarded, without a name or a unit.",
              )}
            </p>
          {/if}
          {#if editable}
            <form
              class="grid items-start gap-4 border-t border-hairline p-3.5 min-[620px]:grid-cols-[1fr_1fr_auto]"
              onsubmit={(event) => {
                event.preventDefault();
                const what = new URLSearchParams({
                  sensor: sensor.id as string,
                  key: picked.trim(),
                });
                goto(`/highlights/${target}?${what}`);
              }}
            >
              <Field label={$_t("Parameter")}>
                {#snippet children(attributes)}
                  <input
                    {...attributes}
                    class="control font-mono"
                    list="{id}-unknown"
                    required
                    maxlength="200"
                    autocapitalize="off"
                    autocomplete="off"
                    spellcheck="false"
                    bind:value={picked}
                  />
                  <datalist id="{id}-unknown">
                    {#each unknown as { key, raw } (key)}
                      <option value={key}>{String(raw)}</option>
                    {/each}
                  </datalist>
                {/snippet}
              </Field>
              <Field label={$_t("This is the")}>
                {#snippet children(attributes)}
                  <select {...attributes} class="control" bind:value={target}>
                    <option value="new">{$_t("Something new")}</option>
                    {#each highlights as highlight (highlight.id)}
                      <option value={highlight.id}>{highlight.name}</option>
                    {/each}
                  </select>
                {/snippet}
              </Field>
              <Button type="submit" class="min-[620px]:mt-6"
                >{$_t("Highlight it")}</Button
              >
            </form>
          {/if}
        </Panel>
      {/if}

      <Panel title={$_t("Sensor")}>
        <form
          {id}
          class="grid items-start gap-4 min-[620px]:grid-cols-2"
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
                disabled={!editable || leaving}
                bind:value={name}
              />
            {/snippet}
          </Field>
          <Field
            label={$_t("Identity used by the firmware")}
            hint={devices
              ? $_t("Devices that have this sensor know it by this word.")
              : ""}
          >
            {#snippet children(attributes)}
              <input
                {...attributes}
                class="control font-mono"
                required
                maxlength="100"
                pattern="[^\s:]+"
                title={$_t("One word, without spaces or colons")}
                autocapitalize="off"
                autocomplete="off"
                spellcheck="false"
                disabled={!editable || leaving}
                bind:value={identity}
              />
            {/snippet}
          </Field>
          <Field label={$_t("Connection")}>
            {#snippet children(attributes)}
              <select
                {...attributes}
                class="control"
                disabled={!editable || leaving}
                bind:value={sensorType}
              >
                {#each Object.entries(SensorTypeName) as [value, label] (value)}
                  <option {value}>{$_t(label)}</option>
                {/each}
              </select>
            {/snippet}
          </Field>
          <Field label={$_t("Most per device, 0 for no limit")}>
            {#snippet children(attributes)}
              <input
                {...attributes}
                class="control"
                type="number"
                min="0"
                step="1"
                required
                disabled={!editable || leaving}
                bind:value={max}
              />
            {/snippet}
          </Field>
          <Field
            label={$_t("Available pins")}
            hint={$_t("With commas between them. Leave it empty if it needs none.")}
          >
            {#snippet children(attributes)}
              <input
                {...attributes}
                class="control font-mono"
                disabled={!editable || leaving}
                bind:value={pins}
              />
            {/snippet}
          </Field>
          <Field label={$_t("Description")}>
            {#snippet children(attributes)}
              <textarea
                {...attributes}
                class="control"
                rows="3"
                disabled={!editable || leaving}
                bind:value={description}
              ></textarea>
            {/snippet}
          </Field>
        </form>
      </Panel>
    {/snippet}

    {#snippet side()}
      {#if sensor}
        <Panel title={$_t("Arriving without a meaning")} flush>
          {#snippet aside()}
            {#if latest}
              <span class="text-[13px]/5 text-muted"
                >{$_t("Latest from {name}", {
                  values: { name: latest.device.name },
                })}</span
              >
            {/if}
          {/snippet}
          {#if unknown.length}
            <ul class="divide-y divide-hairline">
              {#each unknown as { key, sent, raw } (key)}
                <li class="flex items-center justify-between gap-3 px-3.5 py-2">
                  <div class="min-w-0 text-sm">
                    <code class="break-words">{sent}</code>
                    <span class="ml-2 text-muted">{String(raw)}</span>
                  </div>
                  {#if editable}
                    <Button
                      kind="text"
                      onclick={() => {
                        picked = key;
                        document
                          .querySelector<HTMLElement>(`input[list="${id}-unknown"]`)
                          ?.focus();
                      }}
                      >{$_t("Pick")}<span class="sr-only">&nbsp;{key}</span
                      ></Button
                    >
                  {/if}
                </li>
              {/each}
            </ul>
            <p class="border-t border-hairline px-3.5 py-3 text-[13px]/5 text-muted">
              {$_t(
                "Some of these can come from another sensor on the same device.",
              )}
            </p>
          {:else}
            <p class="px-3.5 py-4 text-muted">
              {latest
                ? $_t("Everything in the last message has a meaning.")
                : $_t("No device with this sensor has sent anything yet.")}
            </p>
          {/if}
        </Panel>
      {/if}
    {/snippet}
  </Columns>
</Page>

{#if sensor}
  <DestroyModelModal
    bind:open={asking}
    onDestroy={remove}
    title={$_t("Delete {name}?", { values: { name: sensor.name } })}
    body={$_t("Highlights that come from it lose this source.")}
    btnText="Delete sensor"
  />
{/if}
