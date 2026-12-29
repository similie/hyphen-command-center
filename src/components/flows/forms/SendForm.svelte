<script lang="ts">
  import { Button, Field, Switch } from "$components/ui";
  import { _t, type FlowStep, type IConnection } from "$lib";
  import { wiresFrom } from "$lib/flows/drawing";
  import { actionsFor, answersOn, hostOf, serviceOf } from "$lib/flows/services";
  import { useStudio } from "$lib/flows/studio.svelte";
  import ActionField from "../ActionField.svelte";
  import ConnectionForm from "../ConnectionForm.svelte";
  /** Sending through a connection, or asking it something. */
  let { step }: { step: FlowStep } = $props();

  const studio = useStudio();
  const use = $derived(step.kind as "send" | "ask");
  const around = $derived(studio.around);
  const usable = $derived(
    around.connections.filter(
      (one) => actionsFor(serviceOf(around.services, one), use).length,
    ),
  );
  const connection = $derived(
    usable.find(({ id }) => id === step.settings.connection),
  );
  const service = $derived(serviceOf(around.services, connection));
  const actions = $derived(actionsFor(service, use));
  const action = $derived(
    actions.find(({ name }) => name === step.settings.action),
  );
  const values = $derived((step.settings.values ?? {}) as Record<string, unknown>);
  /** Something goes on with the answer. */
  const followed = $derived(
    step.kind === "send" && answersOn(action) && wiresFrom(studio.shown, step.id).length > 0,
  );
  let making = $state(false);

  const choose = (chosen: IConnection | undefined) => {
    const next = actionsFor(serviceOf(around.services, chosen), use);
    const stays = chosen?.service === connection?.service;
    studio.set(step.id, {
      connection: chosen?.id,
      action: stays ? step.settings.action : next[0]?.name,
      values: stays ? values : {},
    });
  };
  const saved = (made: IConnection) => {
    studio.around = {
      ...around,
      connections: [...around.connections, made].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    };
    choose(made);
  };
</script>

{#if usable.length}
  <Field
    label={$_t("Connection")}
    hint={connection ? hostOf(service, connection) : ""}
  >
    {#snippet children(attributes)}
      <select
        {...attributes}
        class="control"
        disabled={!studio.editable}
        value={connection?.id ?? ""}
        onchange={(event) =>
          choose(usable.find(({ id }) => id === event.currentTarget.value))}
      >
        {#if !connection}<option value="">{$_t("Choose a connection")}</option>{/if}
        {#each usable as one (one.id)}
          <option value={one.id}>{one.name}</option>
        {/each}
      </select>
    {/snippet}
  </Field>
{:else}
  <p class="text-sm/[22px] text-muted">
    {$_t("A connection says where messages go and how Hyphen signs in there. You make it once, and every flow can use it.")}
  </p>
{/if}
{#if studio.editable}
  <div>
    <Button
      kind={usable.length ? "plain" : "main"}
      onclick={() => (making = true)}>{$_t("New connection")}</Button
    >
  </div>
{/if}
{#if actions.length > 1}
  <Field label={$_t("What to do")}>
    {#snippet children(attributes)}
      <select
        {...attributes}
        class="control"
        disabled={!studio.editable}
        value={action?.name ?? ""}
        onchange={(event) =>
          studio.set(step.id, { action: event.currentTarget.value, values: {} })}
      >
        {#each actions as one (one.name)}
          <option value={one.name}>{$_t(one.title)}</option>
        {/each}
      </select>
    {/snippet}
  </Field>
{/if}
{#if step.kind === "ask"}
  <Field
    label={$_t("Name for the answer")}
    hint={$_t("The next steps find the answer under this name.")}
  >
    {#snippet children(attributes)}
      <input
        {...attributes}
        class="control font-mono text-[13px]!"
        autocapitalize="off"
        spellcheck="false"
        readonly={!studio.editable}
        value={step.settings.as ?? ""}
        oninput={(event) =>
          studio.set(step.id, { as: event.currentTarget.value.trim() })}
      />
    {/snippet}
  </Field>
{/if}
{#key action}
  {#each action?.fields ?? [] as field (field.key)}
    <ActionField
      step={step.id}
      {field}
      value={values[field.key]}
      onchange={(value) => {
        const next = { ...values, [field.key]: value };
        if (value === undefined) delete next[field.key];
        studio.set(step.id, { values: next }, `values ${field.key}`);
      }}
    />
  {/each}
{/key}
{#if action && step.kind === "send"}
  <p class="text-[13px]/5 text-muted">
    {#if !action.fields?.length}{$_t("It gets the whole message.")}{/if}
    {$_t(
      "When it doesn't get through, Hyphen tries again by itself, up to {count} times in all. The other steps don't wait for that.",
      { values: { count: action.limits?.tries ?? 5 } },
    )}
  </p>
{/if}

{#if followed}
  <Switch
    label={$_t("Keep a list together")}
    hint={$_t("When the answer is a list, each item goes on by itself. Turn this on to send the list as a whole.")}
    disabled={!studio.editable}
    checked={step.settings.whole === true}
    onchange={(whole) => studio.set(step.id, { whole: whole || undefined })}
  />
{/if}

{#if making}
  <ConnectionForm
    services={around.services.filter((one) => actionsFor(one, use).length)}
    onsaved={saved}
    onclose={() => (making = false)}
  />
{/if}
