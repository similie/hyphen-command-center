<script lang="ts">
  import EditProblem from "$components/fleet/EditProblem.svelte";
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import { Toast } from "$components/toasts";
  import { Button, Drawer, Field, Message, Switch } from "$components/ui";
  import {
    _t,
    DeviceModel,
    ForwardersModel,
    generateUniqueUUID,
    ParameterValueOwnerBy,
    ParametersModel,
    t,
    type IForwarders,
    type IForwarderTemplate,
    type IParameters,
  } from "$lib";
  import { Editing } from "$lib/editing.svelte";
  import {
    asksFor,
    patternOf,
    scopeOf,
    targetAddress,
    targetName,
    targetsFor,
    tidyTarget,
    type Scope,
  } from "$lib/forwarders";
  import { onMount } from "svelte";
  /** Creates a forwarder, or changes one. Its values are saved for it alone. */
  type Named = { id?: unknown; name: string };
  let {
    forwarder,
    device,
    templates,
    sites = [],
    sensors = [],
    devices = [],
    onsaved,
    onclose,
  }: {
    /** Nothing for a new one. */
    forwarder?: IForwarders;
    /** Then it runs only on this device. */
    device?: Named & { identity: string };
    templates: IForwarderTemplate[];
    sites?: Named[];
    sensors?: Named[];
    devices?: Named[];
    onsaved: () => Promise<unknown>;
    onclose: () => void;
  } = $props();

  const id = $props.id();
  const names = { site: sites, sensor: sensors, device: devices };
  const before = forwarder && scopeOf(forwarder, names).on;
  const api = new ForwardersModel();
  const parameters = new ParametersModel();
  const editing = new Editing(
    api,
    // One that never ran gets its place when it is saved.
    forwarder &&
      (before === "nowhere"
        ? { ...forwarder, ownedBy: undefined, owner: undefined }
        : forwarder),
  );
  const own = (forwarder?.id as string) ?? generateUniqueUUID();

  let name = $state(forwarder?.name ?? "");
  let topicPattern = $state(forwarder?.topicPattern ?? "");
  let templateId = $state(String(forwarder?.template ?? ""));
  let on = $state<Scope>(
    device ? "device" : before && before !== "nowhere" ? before : "system",
  );
  let which = $state(String((device?.id ?? forwarder?.owner) || ""));
  const template = $derived(templates.find((one) => one.id === templateId));
  const offered = $derived(
    templates.filter((one) => one.enabled || one.id === templateId),
  );
  const asked = $derived(asksFor(template));
  const targets = $derived((template?.targets ?? []).map(tidyTarget));
  /** The template says something else than when this was saved. */
  const moved = $derived(
    !!forwarder &&
      !!template &&
      targets
        .map((target) => `${targetName(target)} ${targetAddress(target)}`)
        .join() !==
        (forwarder.targets ?? [])
          .map((target) => tidyTarget(target as any))
          .map((target) => `${targetName(target)} ${targetAddress(target)}`)
          .join(),
  );

  // ---------- its values
  type Value = { text: string; secret: boolean };
  let saved = $state.raw<Record<string, IParameters>>({});
  let typed = $state<Record<string, Value>>({});
  let ready = $state(!forwarder);
  let unread = $state(false);
  const placeOf = (parameter: string) =>
    (forwarder?.targets ?? []).flatMap((target, i) =>
      (["headers", "bodyTemplate", "payloadTemplate"] as const).flatMap((part) =>
        ((target as any)[part] ?? []).includes(parameter) ? [`${i}.${part}`] : [],
      ),
    );
  onMount(async () => {
    if (!forwarder) return;
    try {
      const found = await parameters
        .find({
          owner: forwarder.id,
          ownedBy: ParameterValueOwnerBy.INTEGRATION,
        } as any)
        .fetch();
      saved = Object.fromEntries(
        found.flatMap((one) =>
          placeOf(String(one.id)).map((place) => [`${place}.${one.key}`, one]),
        ),
      );
      ready = true;
    } catch (error) {
      console.error("Error reading the values of a forwarder:", error);
      unread = true;
    }
  });
  $effect.pre(() => {
    if (!ready) return;
    for (const { place, fixed } of asked) {
      typed[place] ??= {
        text: saved[place]?.value ?? (saved[place] ? "" : (fixed ?? "")),
        secret: saved[place]?.secret ?? !fixed,
      };
    }
  });
  const isKept = (place: string) => {
    const now = saved[place];
    const { text, secret } = typed[place];
    if (!now) return false;
    return now.secret ? !text && secret : text === now.value && !secret;
  };

  let suggestions = $state<string[]>([]);
  new DeviceModel()
    .latest(device ? { device: String(device.id) } : {})
    .then((found) => {
      const patterns = found.flatMap((one) =>
        one.message ? [patternOf(one.message.topic, one.device.identity)] : [],
      );
      suggestions = [...new Set(patterns)].slice(0, 30);
      if (!topicPattern && suggestions.length === 1) [topicPattern] = suggestions;
    })
    .catch((error) => console.error("Error reading topics:", error));

  let busy = $state(false);
  let asking = $state(false);
  const forget = (all: IParameters[]) =>
    Promise.allSettled(all.map((one) => parameters.remove(one.id as string)));

  const save = async (evenSo = false) => {
    if (!template) return;
    busy = true;
    const made: IParameters[] = [];
    const ids: Record<string, string> = {};
    const replaced = Object.values(saved).filter(
      (one) => !asked.some(({ place }) => saved[place] === one),
    );
    try {
      for (const { place, key } of asked) {
        if (isKept(place)) {
          ids[place] = String(saved[place].id);
          continue;
        }
        const { text, secret } = typed[place];
        const one = await parameters.put(undefined, {
          key,
          value: text,
          secret,
          name: `${name.trim()}, ${key}`,
          owner: own as any,
          ownedBy: ParameterValueOwnerBy.INTEGRATION,
        });
        made.push(one);
        ids[place] = String(one.id);
        if (saved[place]) replaced.push(saved[place]);
      }
    } catch (error) {
      console.error("Error saving the values of a forwarder:", error);
      await forget(made);
      editing.problem = t("Nothing was changed. Try again in a moment.");
      busy = false;
      return;
    }
    const done = await editing.save(
      {
        ...(!forwarder && { id: own as any, enabled: true, order: 0 }),
        name: name.trim(),
        topicPattern: topicPattern.trim(),
        template: templateId as any,
        targets: targetsFor(template, ids),
        ownedBy: on as ParameterValueOwnerBy,
        ...(on !== "system" && { owner: which as any }),
      },
      evenSo,
    );
    if (!done) {
      await forget(made);
      busy = false;
      return;
    }
    // Nothing uses these any more.
    await forget(replaced);
    onclose();
    await onsaved();
    Toast.success(t("{name} was saved", { values: { name: done.name } }), 5000);
  };
  const remove = async () => {
    if (!(await editing.remove())) return;
    await forget(Object.values(saved));
    // The page forgets it as soon as it has read the list again.
    const values = { name: name.trim() };
    onclose();
    await onsaved();
    Toast.success(t("{name} was deleted", { values }), 5000);
  };
  const PLACES = {
    headers: "header",
    bodyTemplate: "in the message",
    payloadTemplate: "in the message",
  };
</script>

<Drawer
  open
  wide
  title={forwarder
    ? $_t("Configure {name}", { values: { name: forwarder.name } })
    : $_t("Create a forwarder")}
  {onclose}
>
  <form
    {id}
    class="grid gap-5"
    onsubmit={(event) => {
      event.preventDefault();
      save();
    }}
  >
    {#if !offered.length}
      <Message title={$_t("There are no templates yet")}>
        {$_t(
          "A template says where to send to and what has to be known for it. A user manager can create one under Forwarders.",
        )}
      </Message>
    {/if}
    <Field
      label={$_t("Template")}
      hint={template?.description ||
        $_t("Where it sends to, and how the message is changed on its way.")}
    >
      {#snippet children(attributes)}
        <select
          {...attributes}
          class="control"
          required
          disabled={!!forwarder && !!template}
          bind:value={templateId}
        >
          <option value="" disabled>{$_t("Choose a template")}</option>
          {#each offered as one (one.id)}
            <option value={one.id}>{one.name}</option>
          {/each}
        </select>
      {/snippet}
    </Field>
    {#if targets.length}
      <ul class="grid gap-1 text-[13px]/5 text-muted">
        {#each targets as target, i (i)}
          <li>
            {targetName(target)}
            <code class="break-all">{targetAddress(target)}</code>
          </li>
        {/each}
      </ul>
    {/if}
    {#if moved}
      <Message kind="warning" title={$_t("The template was changed since")}>
        {$_t("Until you save, this forwarder still sends to the old address.")}
      </Message>
    {/if}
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

    {#if device}
      <p class="text-muted">
        {$_t("Runs only on {name}.", { values: { name: device.name } })}
      </p>
    {:else}
      <div class="grid items-start gap-5 min-[560px]:grid-cols-2">
        <Field label={$_t("Runs on")}>
          {#snippet children(attributes)}
            <select
              {...attributes}
              class="control"
              bind:value={() => on,
              (next) => {
                on = next;
                which = "";
              }}
            >
              <option value="system">{$_t("All devices")}</option>
              <option value="site">{$_t("The devices of a site")}</option>
              <option value="sensor">{$_t("Every device with a sensor")}</option>
              <option value="device">{$_t("One device")}</option>
            </select>
          {/snippet}
        </Field>
        {#if on !== "system"}
          <Field
            label={{
              site: $_t("Site"),
              sensor: $_t("Sensor"),
              device: $_t("Device"),
            }[on]}
          >
            {#snippet children(attributes)}
              <select {...attributes} class="control" required bind:value={which}>
                <option value="" disabled>{$_t("Choose")}</option>
                {#each names[on as "site" | "sensor" | "device"] as one (one.id)}
                  <option value={one.id}>{one.name}</option>
                {/each}
              </select>
            {/snippet}
          </Field>
        {/if}
      </div>
    {/if}

    <Field
      label={$_t("Which messages, by their topic")}
      hint={$_t("+ stands for one part and # for everything after it. # alone is every message.")}
    >
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control font-mono"
          required
          list="{id}-topics"
          autocapitalize="off"
          autocomplete="off"
          spellcheck="false"
          bind:value={topicPattern}
        />
        <datalist id="{id}-topics">
          {#each suggestions as one (one)}<option value={one}></option>{/each}
        </datalist>
      {/snippet}
    </Field>

    {#if unread}
      <Message kind="problem" title={$_t("Its values did not load")}>
        {$_t("It keeps running as it is. Close this and try again.")}
      </Message>
    {:else if ready && asked.length}
      <fieldset class="grid gap-5 rounded-lg border border-hairline p-3.5">
        <legend class="px-1.5 text-sm font-medium"
          >{$_t("What the template asks for")}</legend
        >
        {#each asked as { place, key, part, target } (place)}
          {@const now = saved[place]}
          {#if typed[place]}
            <div class="grid gap-1">
              <Field
                label={targets.length > 1
                  ? `${key}, ${$_t(PLACES[part])}, ${targetName(targets[target])} ${target + 1}`
                  : `${key}, ${$_t(PLACES[part])}`}
              >
                {#snippet children(attributes)}
                  <input
                    {...attributes}
                    class="control"
                    type={typed[place].secret ? "password" : "text"}
                    required={!now?.secret || !typed[place].secret}
                    placeholder={now?.secret
                      ? $_t("Saved. Type to replace it.")
                      : ""}
                    autocomplete="new-password"
                    autocapitalize="off"
                    spellcheck="false"
                    bind:value={typed[place].text}
                  />
                {/snippet}
              </Field>
              <Switch
                label={$_t("Keep it secret")}
                hint={typed[place].secret
                  ? $_t("Stored encrypted. Nobody can read it back here.")
                  : ""}
                bind:checked={typed[place].secret}
              />
            </div>
          {/if}
        {/each}
      </fieldset>
    {/if}
    <EditProblem {editing} onsave={() => save(true)} />
  </form>
  {#snippet footer()}
    {#if forwarder}
      <Button
        kind="destructive"
        class="mr-auto"
        disabled={busy || editing.busy}
        onclick={() => (asking = true)}>{$_t("Delete")}</Button
      >
    {/if}
    <Button onclick={onclose}>{$_t("Cancel")}</Button>
    <Button
      kind="main"
      type="submit"
      form={id}
      busy={busy || editing.busy}
      disabled={!ready || !template}
      >{forwarder ? $_t("Save forwarder") : $_t("Create forwarder")}</Button
    >
  {/snippet}
</Drawer>

<DestroyModelModal
  bind:open={asking}
  onDestroy={remove}
  title={$_t("Delete {name}?", { values: { name: forwarder?.name ?? "" } })}
  body={$_t(
    "It stops sending right away, and its saved values are deleted. The devices are not affected. To stop it for a while, turn it off instead.",
  )}
  btnText="Delete forwarder"
/>
