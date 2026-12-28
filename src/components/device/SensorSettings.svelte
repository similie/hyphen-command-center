<script lang="ts">
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import { Toast } from "$components/toasts";
  import { Button, Drawer, Field, Message } from "$components/ui";
  import {
    _t,
    clashes,
    DeviceModel,
    t,
    type HighlightDisplay,
    type SensorSetting,
  } from "$lib";
  import { SENSOR_COMMANDS } from "$lib/commands";
  import { whyNot } from "$lib/editing.svelte";
  import { FROM_PROFILE } from "$lib/highlights";
  import { openDevice } from "$lib/open-device.svelte";
  import { highlightsFrom } from "$lib/words";
  /** What is different about one sensor of this device. Empty follows the highlight. */
  let { sensorKey, onclose }: { sensorKey: string; onclose: () => void } = $props();
  const id = $props.id();
  const open = openDevice();
  const api = new DeviceModel();

  // As it was when the form opened.
  const fromProfile = sensorKey === FROM_PROFILE;
  const sensorId = open.sensors.find(({ key }) => key === sensorKey)?.sensor;
  const sensor = open.library.find((one) => one.id === sensorId);
  const name = sensor?.name ?? t("From the profile");
  const settingIn = (settings: SensorSetting[] = []): SensorSetting =>
    settings.find(({ key }) => key === sensorKey) ?? {
      key: sensorKey,
      nickname: null,
      overrides: {},
    };
  const before = settingIn(open.latest?.settings);
  const sources = (
    fromProfile
      ? highlightsFrom(open.highlights, "profile", open.device.profile as string)
      : highlightsFrom(open.highlights, "sensor", sensorId as string)
  ).filter(
    ({ source }, i, all) =>
      all.findIndex((other) => other.source.key === source.key) === i,
  );

  type Draft = { show: HighlightDisplay | "hidden" | ""; offset: number | null };
  let nickname = $state(before.nickname ?? "");
  let drafts = $state<Record<string, Draft>>(
    Object.fromEntries(
      sources.map(({ source: { key } }) => [
        key,
        {
          show: before.overrides[key]?.show ?? "",
          offset: before.overrides[key]?.offset ?? null,
        },
      ]),
    ),
  );
  let busy = $state(false);
  let clash = $state(false);
  let problem = $state("");
  let asking = $state(false);

  const DISPLAYS: Record<HighlightDisplay | "hidden", string> = {
    line: "Line chart",
    bar: "Bar chart",
    number: "Number only",
    hidden: "Not shown, only stored",
  };

  const save = async (evenSo = false) => {
    busy = true;
    problem = "";
    clash = false;
    // What this form doesn't know, such as another name, stays as it is.
    const overrides = { ...before.overrides };
    for (const [key, { show, offset }] of Object.entries(drafts)) {
      const { show: _show, offset: _offset, ...rest } = overrides[key] ?? {};
      const next = {
        ...rest,
        ...(show && { show }),
        ...(offset !== null && offset !== undefined && { offset }),
      };
      if (Object.keys(next).length) overrides[key] = next;
      else delete overrides[key];
    }
    const ours = { nickname: nickname.trim() || null, overrides };
    try {
      if (!evenSo) {
        const [fresh] = await api.latest({ device: String(open.device.id) });
        if (clashes(before, ours, settingIn(fresh?.settings)).length) {
          clash = true;
          return;
        }
      }
      await api.saveSensorSetting(open.device.id, { key: sensorKey, ...ours });
      await open.loadLatest();
      Toast.success(t("{name} was saved", { values: { name } }), 5000);
      onclose();
    } catch (error) {
      console.error("Error saving a sensor of a device:", error);
      problem = whyNot(error, t("Nothing was changed. Try again in a moment."));
    } finally {
      busy = false;
    }
  };

  const asks = $derived(open.offers(SENSOR_COMMANDS.remove));
  const remove = async () => {
    busy = true;
    problem = "";
    try {
      const { command, removed } = await api.removeSensor(
        open.device.id,
        sensorKey,
      );
      if (command) open.know(command);
      await open.loadLatest();
      Toast.success(
        removed
          ? t("{name} was taken off", { values: { name } })
          : t("{name} stays listed until the device confirms", { values: { name } }),
        6000,
      );
      onclose();
    } catch (error) {
      console.error("Error taking a sensor off:", error);
      problem = whyNot(error, t("Nothing was changed. Try again in a moment."));
    } finally {
      busy = false;
    }
  };
</script>

<Drawer open title={$_t("Configure {name}", { values: { name } })} {onclose}>
  <form
    {id}
    class="grid gap-5"
    onsubmit={(event) => {
      event.preventDefault();
      save();
    }}
  >
    {#if !fromProfile}
      <Field
        label={$_t("Name on this device")}
        hint={$_t("Tells two of the same apart, such as \"40 cm deep\".")}
      >
        {#snippet children(attributes)}
          <input
            {...attributes}
            class="control"
            maxlength="100"
            bind:value={nickname}
          />
        {/snippet}
      </Field>
    {/if}
    {#each sources as { highlight, source } (source.key)}
      <fieldset class="grid gap-4 rounded-lg border border-hairline p-3.5">
        <legend class="px-1.5 text-sm font-medium"
          >{source.label ?? highlight.name}
          <code class="ml-1 text-[13px] text-muted">{source.key}</code></legend
        >
        <Field label={$_t("Show as")}>
          {#snippet children(attributes)}
            <select
              {...attributes}
              class="control"
              bind:value={drafts[source.key].show}
            >
              <option value=""
                >{$_t("As in the highlight: {display}", {
                  values: { display: $_t(DISPLAYS[highlight.show]) },
                })}</option
              >
              {#each Object.entries(DISPLAYS) as [value, label] (value)}
                <option {value}>{$_t(label)}</option>
              {/each}
            </select>
          {/snippet}
        </Field>
        <Field
          label={`${source.ask ?? $_t("Added to every reading")}${highlight.unit ? `, ${highlight.unit}` : ""}`}
          hint={source.offset
            ? $_t("Empty follows the highlight, which adds {offset}.", {
                values: { offset: source.offset },
              })
            : ""}
        >
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control"
              type="number"
              step="any"
              bind:value={drafts[source.key].offset}
            />
          {/snippet}
        </Field>
      </fieldset>
    {:else}
      <p class="text-muted">
        {$_t(
          "Nobody said yet what its values mean, so there is nothing to show differently.",
        )}
        <a class="link text-ink" href="/highlights">{$_t("Highlights")}</a>
      </p>
    {/each}
    <p class="text-[13px]/5 text-muted">
      {$_t("This changes what is shown. What the device sends is stored and forwarded as it is.")}
    </p>
    {#if clash}
      <Message
        kind="warning"
        title={$_t("Someone else changed this while you were editing")}
      >
        {$_t("Open the page again to see their version, or save yours over it.")}
        {#snippet actions()}
          <Button onclick={() => save(true)}>{$_t("Save mine")}</Button>
        {/snippet}
      </Message>
    {:else if problem}
      <Message kind="problem" title={$_t("That did not work")}>{problem}</Message>
    {/if}
  </form>
  {#snippet footer()}
    {#if !fromProfile}
      <Button
        kind="destructive"
        class="mr-auto"
        disabled={busy}
        onclick={() => (asking = true)}>{$_t("Take it off")}</Button
      >
    {/if}
    <Button onclick={onclose}>{$_t("Cancel")}</Button>
    <Button kind="main" type="submit" form={id} {busy}>{$_t("Save")}</Button>
  {/snippet}
</Drawer>

<DestroyModelModal
  bind:open={asking}
  onDestroy={remove}
  title={$_t("Take {name} off this device?", { values: { name } })}
  body={asks
    ? $_t(
        "The device is asked to stop reading it. It stays on the list until the device confirms. Its name and corrections here are lost then, stored messages stay.",
      )
    : $_t(
        "This device doesn't take sensors from here, so only the list changes. Its name and corrections here are lost, stored messages stay.",
      )}
  btnText="Take it off"
/>
