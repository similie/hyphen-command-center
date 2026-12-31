<script lang="ts">
  import CommandValue from "$components/device/CommandValue.svelte";
  import { Button, Choices, Field, Panel, Switch } from "$components/ui";
  import {
    _t,
    CommandDescriptionModel,
    DeviceConfigActionType,
    type CommandInput,
    type ForAgents,
    type ICommandDescription,
    type IDeviceProfile,
  } from "$lib";
  import { CloseOutline } from "flowbite-svelte-icons";
  import EditorPage from "./EditorPage.svelte";
  /** What one function or variable does. Nothing about a device is known without it. */
  let {
    description: record,
    profiles,
    name: asked,
    profile: from,
    again,
  }: {
    description?: ICommandDescription;
    profiles: IDeviceProfile[];
    /** To start with, when another page sent someone here. */
    name: string;
    profile: string;
    again: () => Promise<void>;
  } = $props();

  const input = record?.input;
  let type = $state(record?.type ?? DeviceConfigActionType.FUNCTION);
  let name = $state(record?.name ?? asked);
  let profile = $state(String(record?.profile ?? from));
  let description = $state(record?.description ?? "");
  let kind = $state<CommandInput["kind"]>(input?.kind ?? "text");
  let min = $state<number | null>(input?.min ?? null);
  let max = $state<number | null>(input?.max ?? null);
  let whole = $state(input?.whole ?? false);
  let unit = $state(input?.unit ?? "");
  let hint = $state(input?.hint ?? "");
  let secret = $state(input?.secret ?? false);
  let choices = $state((input?.choices ?? []).map((one) => ({ ...one })));
  let refusals = $state(
    (record?.refusals ?? []).map(({ answer, reason }) => ({
      answer,
      reason: reason ?? "",
    })),
  );
  let repeat = $state(record?.repeat ?? false);
  let confirm = $state(record?.confirm ?? "");
  let hidden = $state(record?.listed === false);
  let agents = $state<ForAgents>(record?.agents ?? "ask");
  let example = $state("");

  const isFunction = $derived(type === DeviceConfigActionType.FUNCTION);
  const isEmpty = (value: unknown) =>
    value === null || value === undefined || value === "";
  const made = $derived({
    kind,
    ...(kind === "number" && {
      ...(!isEmpty(min) && { min }),
      ...(!isEmpty(max) && { max }),
      ...(whole && { whole }),
    }),
    ...(kind !== "none" && kind !== "choice" && unit.trim() && { unit: unit.trim() }),
    ...(kind === "choice" && {
      choices: choices.map(({ value, label }) => ({
        value: value.trim(),
        label: label.trim(),
      })),
    }),
    ...(kind === "text" && {
      ...(hint.trim() && { hint: hint.trim() }),
      ...(secret && { secret }),
    }),
  } as CommandInput);

  const values = (): Partial<ICommandDescription> => ({
    type,
    name: name.trim(),
    profile: profile || null,
    description: description.trim() || null,
    input: $state.snapshot(made) as CommandInput,
    refusals: refusals.map(({ answer, reason }) => ({
      answer: answer.trim(),
      ...(reason.trim() && { reason: reason.trim() }),
    })),
    repeat: isFunction && repeat,
    confirm: (isFunction && !repeat && confirm.trim()) || null,
    listed: !(isFunction && hidden),
    agents: isFunction || agents === "never" ? agents : "safe",
  });
</script>

<EditorPage
  api={new CommandDescriptionModel()}
  {record}
  title={$_t("Describe a function")}
  about={$_t(
    "This changes what people see and what is sent. It doesn't change the firmware.",
  )}
  back={{ href: "/admin/devices/commands", label: $_t("Functions") }}
  {values}
  {again}
  blocked={kind === "choice" && !choices.length}
  deleting={$_t(
    "It can still be called. People then see the plain name, and the answer as it came.",
  )}
>
  {#snippet main()}
    <Panel title={$_t("What it is")}>
      <div class="grid items-start gap-5 min-[620px]:grid-cols-2">
        <Field label={$_t("Kind")}>
          {#snippet children(attributes)}
            <select {...attributes} class="control" bind:value={type}>
              <option value={DeviceConfigActionType.FUNCTION}
                >{$_t("Function, it does something")}</option
              >
              <option value={DeviceConfigActionType.VARIABLE}
                >{$_t("Variable, it is only read")}</option
              >
            </select>
          {/snippet}
        </Field>
        <Field label={$_t("Devices")}>
          {#snippet children(attributes)}
            <select {...attributes} class="control" bind:value={profile}>
              <option value="">{$_t("Every device")}</option>
              {#each profiles as one (one.id)}
                <option value={one.id}>{one.name}</option>
              {/each}
            </select>
          {/snippet}
        </Field>
      </div>
      <div class="mt-5 grid gap-5">
        <Field
          label={$_t("Name in the firmware")}
          hint={$_t("Exactly as the device registers it. A * at the end stands for anything.")}
        >
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control font-mono"
              required
              autocapitalize="off"
              spellcheck="false"
              bind:value={name}
            />
          {/snippet}
        </Field>
        <Field label={$_t("What it does")}>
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

    <Panel title={isFunction ? $_t("What to type for it") : $_t("What it answers")}>
      <div class="grid gap-5">
        <Field label={$_t("Value")}>
          {#snippet children(attributes)}
            <select {...attributes} class="control" bind:value={kind}>
              {#if isFunction}<option value="none">{$_t("Nothing")}</option>{/if}
              <option value="number">{$_t("A number")}</option>
              <option value="choice">{$_t("One of a list")}</option>
              <option value="text">{$_t("Text")}</option>
            </select>
          {/snippet}
        </Field>
        {#if kind === "number"}
          <div class="grid items-start gap-5 min-[620px]:grid-cols-3">
            <Field label={$_t("Lowest")}>
              {#snippet children(attributes)}
                <input
                  {...attributes}
                  class="control"
                  type="number"
                  step="any"
                  bind:value={min}
                />
              {/snippet}
            </Field>
            <Field label={$_t("Highest")}>
              {#snippet children(attributes)}
                <input
                  {...attributes}
                  class="control"
                  type="number"
                  step="any"
                  min={min ?? undefined}
                  bind:value={max}
                />
              {/snippet}
            </Field>
            <Field label={$_t("Unit")}>
              {#snippet children(attributes)}
                <input
                  {...attributes}
                  class="control"
                  maxlength="20"
                  bind:value={unit}
                />
              {/snippet}
            </Field>
          </div>
          <Switch label={$_t("Only whole numbers")} bind:checked={whole} />
        {:else if kind === "choice"}
          <div class="grid gap-2.5">
            {#each choices as choice, i (i)}
              <div
                class="grid grid-cols-[minmax(0,0.6fr)_minmax(0,1fr)_44px] gap-2"
              >
                <input
                  class="control font-mono"
                  aria-label={$_t("What is sent")}
                  placeholder={$_t("What is sent")}
                  required
                  bind:value={choice.value}
                />
                <input
                  class="control"
                  aria-label={$_t("What people see")}
                  placeholder={$_t("What people see")}
                  required
                  bind:value={choice.label}
                />
                <Button class="px-0!" onclick={() => choices.splice(i, 1)}>
                  <CloseOutline class="size-4" aria-hidden="true" />
                  <span class="sr-only"
                    >{$_t("Remove {name}", {
                      values: { name: choice.label },
                    })}</span
                  >
                </Button>
              </div>
            {/each}
            <div>
              <Button onclick={() => choices.push({ value: "", label: "" })}
                >{$_t("Add a choice")}</Button
              >
            </div>
          </div>
        {:else if kind === "text" && isFunction}
          <Field
            label={$_t("Example")}
            hint={$_t("Shown in the empty field, such as SMART1500.")}
          >
            {#snippet children(attributes)}
              <input {...attributes} class="control" bind:value={hint} />
            {/snippet}
          </Field>
          <Switch
            label={$_t("It is a secret")}
            hint={$_t("Such as a password. It is not kept in the list of calls.")}
            bind:checked={secret}
          />
        {/if}
      </div>
    </Panel>
  {/snippet}
  {#snippet side()}
    {#if isFunction}
      <Panel title={$_t("How it looks")}>
        <div class="flex items-center justify-between gap-3">
          <code class="min-w-0 break-all">{name || $_t("Name")}</code>
          <div class="w-44">
            {#key kind}
              <CommandValue
                input={{ ...made, secret: false }}
                label={$_t("Example")}
                optional
                bind:value={example}
              />
            {/key}
          </div>
        </div>
        <p class="mt-2 text-[13px]/5 text-muted">
          {description || $_t("Nobody described this one yet")}
        </p>
      </Panel>
      <Panel title={$_t("Answers that mean no")}>
        <div class="grid gap-2.5">
          <p class="text-[13px]/5 text-muted">
            {$_t("Any other answer counts as confirmed.")}
          </p>
          {#each refusals as refusal, i (i)}
            <div class="grid grid-cols-[minmax(0,0.5fr)_minmax(0,1fr)_44px] gap-2">
              <input
                class="control font-mono"
                aria-label={$_t("Answer")}
                placeholder={$_t("Answer")}
                required
                bind:value={refusal.answer}
              />
              <input
                class="control"
                aria-label={$_t("What it means")}
                placeholder={$_t("What it means")}
                bind:value={refusal.reason}
              />
              <Button class="px-0!" onclick={() => refusals.splice(i, 1)}>
                <CloseOutline class="size-4" aria-hidden="true" />
                <span class="sr-only"
                  >{$_t("Remove {name}", {
                    values: { name: refusal.answer },
                  })}</span
                >
              </Button>
            </div>
          {/each}
          <div>
            <Button onclick={() => refusals.push({ answer: "", reason: "" })}
              >{$_t("Add an answer")}</Button
            >
          </div>
        </div>
      </Panel>
      <Panel title={$_t("Sending it")}>
        <div class="grid gap-5">
          <Switch
            label={$_t("Safe to repeat")}
            hint={$_t(
              "Doing it twice is the same as doing it once. Without an answer it is sent again after the next message, for a day at most.",
            )}
            bind:checked={repeat}
          />
          {#if !repeat}
            <Field
              label={$_t("Ask first")}
              hint={$_t("What happens when it is called. Empty sends it right away.")}
            >
              {#snippet children(attributes)}
                <textarea
                  {...attributes}
                  class="control"
                  rows="2"
                  bind:value={confirm}
                ></textarea>
              {/snippet}
            </Field>
          {/if}
          <Switch
            label={$_t("Another page takes care of it")}
            hint={$_t("Then it is only named under Controls, without a button.")}
            bind:checked={hidden}
          />
        </div>
      </Panel>
    {:else}
      <Panel title={$_t("How it looks")}>
        <p class="text-muted">
          {$_t("Shown under Variables on the Controls page of a device.")}
        </p>
      </Panel>
    {/if}
    <Panel title={$_t("Agents")}>
      {#if isFunction && (hidden || (kind === "text" && secret))}
        <p class="text-[13px]/5 text-muted">
          {hidden
            ? $_t("Agents can't use it, because another page takes care of it.")
            : $_t("Agents can't use it, because it is a secret.")}
        </p>
      {:else if isFunction}
        <Choices
          legend={$_t("What an agent such as Claude may do with it")}
          bind:value={agents}
          choices={[
            {
              value: "safe",
              label: $_t("Safe"),
              about: $_t("It does no harm at a wrong moment. An agent that runs safe functions can use it."),
            },
            {
              value: "ask",
              label: $_t("Needs approval"),
              about: $_t("Only for agents that run every function, and they are told to ask a person first. An app that runs functions doesn't ask."),
            },
            {
              value: "never",
              label: $_t("Not for agents"),
              about: $_t("Only people use it."),
            },
          ]}
        />
      {:else}
        <Choices
          legend={$_t("What an agent such as Claude may do with it")}
          bind:value={
            () => (agents === "never" ? "never" : "safe"),
            (value) => (agents = value)
          }
          choices={[
            { value: "safe", label: $_t("Read it") },
            { value: "never", label: $_t("Not for agents") },
          ]}
        />
      {/if}
    </Panel>
  {/snippet}
</EditorPage>
