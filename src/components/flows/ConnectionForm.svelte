<script lang="ts">
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import { Toast } from "$components/toasts";
  import { Button, Choices, Drawer, Field, Message, Switch } from "$components/ui";
  import {
    _t,
    ConnectionModel,
    siteUser,
    t,
    UserRoles,
    type IConnection,
    type Service,
    type ServiceField,
    type SignInKind,
  } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { SIGN_IN_WORDS, signInFields, signInsOf } from "$lib/flows/services";
  import { bodyFrom, bodyText } from "$lib/flows/values";
  import Remove from "./Remove.svelte";
  /**
   * A place that flows send to or ask. The form follows from the description
   * of its service. What signs in goes to the API once and never comes back.
   */
  let {
    services,
    connection,
    uses = [],
    onsaved,
    onremoved,
    onclose,
  }: {
    services: Service[];
    /** Nothing for a new one. */
    connection?: IConnection;
    /** The names of the flows that use it. */
    uses?: string[];
    onsaved: (saved: IConnection) => void;
    onremoved?: () => void;
    onclose: () => void;
  } = $props();

  const api = new ConnectionModel();
  // svelte-ignore state_referenced_locally
  const old = connection;
  // svelte-ignore state_referenced_locally
  let service = $state(old?.service ?? (services.length === 1 ? services[0].name : ""));
  const about = $derived(services.find(({ name }) => name === service));
  let name = $state(old?.name ?? "");
  let values = $state<Record<string, any>>({ ...old?.values });
  let kind = $state<SignInKind | undefined>(old?.signIn);
  let secrets = $state<Record<string, string>>({});
  let headers = $state<{ key: string; value: string }[]>([]);
  let gone = $state<string[]>([]);
  let inside = $state((old?.inside ?? []).join("\n"));
  let open = $state(true);
  let busy = $state(false);
  let problem = $state("");
  let asking = $state(false);

  const signIns = $derived(about ? signInsOf(about) : []);
  const signIn = $derived(signIns.find((one) => one.kind === kind) ?? signIns[0]);
  const fields = $derived(signIn && signInFields(signIn));
  /** Saved under this way to sign in. After another choice they don't count. */
  const kept = $derived(
    old && signIn?.kind === old.signIn
      ? old.secrets.filter((key) => !gone.includes(key))
      : [],
  );
  const admin = $derived($siteUser?.role === UserRoles.ADMIN);
  // The usual name is the one of the service, until somebody writes another.
  const usual = $derived(about?.title ?? "");

  const title = ({ key, title, optional }: ServiceField) => {
    const words = $_t(title ?? key);
    return optional ? $_t("{name} (optional)", { values: { name: words } }) : words;
  };
  const given = () => {
    const all = (about?.fields ?? []).flatMap((field) => {
      const value = values[field.key] ?? field.default;
      return value === undefined || value === "" ? [] : [[field.key, value]];
    });
    const written = fields
      ? Object.entries(secrets).filter(([, value]) => value)
      : headers.filter(({ key, value }) => key.trim() && value).map(({ key, value }) => [key.trim(), value]);
    const removed = fields ? [] : gone.map((key) => [key, null]);
    return {
      name: name.trim() || usual,
      values: Object.fromEntries(all),
      signIn: signIn.kind,
      ...((!old || written.length || removed.length || signIn.kind !== old.signIn) && {
        secrets: Object.fromEntries([...removed, ...written]),
      }),
    };
  };
  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    busy = true;
    problem = "";
    try {
      const next = given();
      let saved = old
        ? await api.write(next, old.id as string)
        : await api.write({ service, ...next });
      const addresses = inside.split(/[\s,]+/).filter(Boolean);
      if (admin && addresses.join() !== (old?.inside ?? []).join())
        saved = await api.allowInside(saved.id as string, addresses);
      Toast.success(t("{name} is saved", { values: { name: saved.name } }), 4000);
      onsaved(saved);
      open = false;
      onclose();
    } catch (error) {
      console.error("Error saving a connection:", whyNot(error, "no answer"));
      problem = whyNot(error, t("Nothing was changed. Try again in a moment."));
    }
    busy = false;
  };
  const remove = async () => {
    busy = true;
    problem = "";
    try {
      await api.remove(old!.id as string);
      Toast.success(t("{name} is deleted", { values: { name: old!.name } }), 4000);
      open = false;
      onremoved?.();
      onclose();
    } catch (error) {
      console.error("Error deleting a connection:", error);
      problem = whyNot(error, t("Nothing was changed. Try again in a moment."));
    }
    busy = false;
  };
  const form = $props.id();
</script>

<Drawer
  bind:open
  title={old ? old.name : $_t("New connection")}
  {onclose}
>
  <form id={form} class="grid gap-5" onsubmit={save} autocomplete="off">
    {#if !old && services.length > 1}
      <Choices
        legend={$_t("Where to")}
        value={service}
        choices={services.map(({ name, title, about }) => ({
          value: name,
          label: $_t(title),
          about: about && $_t(about),
        }))}
        onchange={(next) => {
          service = next;
          kind = undefined;
          values = {};
          secrets = {};
          headers = [];
        }}
      />
    {/if}
    {#if about}
      <Field
        label={$_t("Name")}
        hint={$_t("How you recognise it in a flow.")}
      >
        {#snippet children(attributes)}
          <input
            {...attributes}
            class="control"
            maxlength="100"
            placeholder={$_t(usual)}
            bind:value={name}
          />
        {/snippet}
      </Field>
      {#each about.fields ?? [] as field (field.key)}
        {#if field.kind === "yes-no"}
          <Switch
            label={title(field)}
            checked={(values[field.key] ?? field.default) === true}
            onchange={(checked) => (values[field.key] = checked)}
          />
        {:else}
          <Field
            label={title(field)}
            hint={field.hint
              ? $_t("For example {example}", { values: { example: field.hint } })
              : ""}
          >
            {#snippet children(attributes)}
              {#if field.kind === "choice"}
                <select
                  {...attributes}
                  class="control"
                  required={!field.optional}
                  value={values[field.key] ?? field.default ?? ""}
                  onchange={(event) => (values[field.key] = event.currentTarget.value)}
                >
                  <option value=""></option>
                  {#each field.choices ?? [] as choice (choice)}
                    <option value={choice}>{choice}</option>
                  {/each}
                </select>
              {:else if field.kind === "json" || field.kind === "pairs"}
                <textarea
                  {...attributes}
                  class="control font-mono text-[13px]!"
                  rows="4"
                  required={!field.optional}
                  value={values[field.key] ? bodyText(values[field.key]) : ""}
                  onchange={(event) =>
                    (values[field.key] = bodyFrom(event.currentTarget.value).value)}
                ></textarea>
              {:else}
                <input
                  {...attributes}
                  class="control"
                  type={field.kind === "number"
                    ? "number"
                    : field.kind === "address"
                      ? "url"
                      : "text"}
                  step="any"
                  autocapitalize="off"
                  spellcheck="false"
                  required={!field.optional && field.default === undefined}
                  value={values[field.key] ?? field.default ?? ""}
                  oninput={(event) => {
                    const { value } = event.currentTarget;
                    values[field.key] =
                      field.kind === "number" && value ? Number(value) : value;
                  }}
                />
              {/if}
            {/snippet}
          </Field>
        {/if}
      {/each}

      {#if signIns.length > 1}
        <Field label={$_t("How Hyphen signs in there")}>
          {#snippet children(attributes)}
            <select
              {...attributes}
              class="control"
              value={signIn.kind}
              onchange={(event) => {
                kind = event.currentTarget.value as SignInKind;
                secrets = {};
                headers = kind === "headers" ? [{ key: "", value: "" }] : [];
              }}
            >
              {#each signIns as one (one.kind)}
                <option value={one.kind}>{$_t(SIGN_IN_WORDS[one.kind])}</option>
              {/each}
            </select>
          {/snippet}
        </Field>
      {/if}
      {#each fields ?? [] as field (field.key)}
        <Field
          label={title(field)}
          hint={kept.includes(field.key)
            ? $_t("One is saved, and nobody can read it. Write another to replace it.")
            : $_t("It is kept encrypted, and nobody can read it again.")}
        >
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control"
              type="password"
              autocomplete="new-password"
              data-1p-ignore
              data-lpignore="true"
              required={!field.optional && !kept.includes(field.key)}
              placeholder={kept.includes(field.key) ? "••••••••" : ""}
              value={secrets[field.key] ?? ""}
              oninput={(event) => (secrets[field.key] = event.currentTarget.value)}
            />
          {/snippet}
        </Field>
      {/each}
      {#if signIn.kind === "headers" && !fields}
        <div class="grid gap-2">
          <p class="text-[13px]/5 text-muted">
            {$_t("Headers are kept encrypted, and nobody can read them again.")}
          </p>
          {#each kept as key (key)}
            <div class="flex items-center gap-1">
              <span class="control min-w-0 flex-1 truncate font-mono text-[13px]!"
                >{key}: ••••••••</span
              >
              <Remove
                label={$_t("Remove {name}", { values: { name: key } })}
                onclick={() => (gone = [...gone, key])}
              />
            </div>
          {/each}
          {#each headers as header, i (i)}
            <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] gap-1">
              <input
                class="control font-mono text-[13px]!"
                aria-label={$_t("Name of the header")}
                placeholder={$_t("Name")}
                autocapitalize="off"
                spellcheck="false"
                bind:value={header.key}
              />
              <input
                class="control"
                type="password"
                autocomplete="new-password"
                data-1p-ignore
                data-lpignore="true"
                aria-label={$_t("Value of the header")}
                placeholder={$_t("Value")}
                bind:value={header.value}
              />
              <Remove
                label={$_t("Remove {name}", {
                  values: { name: header.key || t("this header") },
                })}
                onclick={() => headers.splice(i, 1)}
              />
            </div>
          {/each}
          <div>
            <Button onclick={() => headers.push({ key: "", value: "" })}
              >{$_t("Add a header")}</Button
            >
          </div>
        </div>
      {/if}

      {#if about.fields?.some(({ kind }) => kind === "address")}
        {#if admin}
          <Field
            label={$_t("Addresses inside the network of this server (optional)")}
            hint={$_t(
              "Hyphen refuses these, because the server can reach machines there that people can't. Only an admin allows one, such as 192.168.1.20:1880. One on each line.",
            )}
          >
            {#snippet children(attributes)}
              <textarea
                {...attributes}
                class="control font-mono text-[13px]!"
                rows="2"
                autocapitalize="off"
                spellcheck="false"
                bind:value={inside}
              ></textarea>
            {/snippet}
          </Field>
        {:else if old?.inside.length}
          <p class="text-[13px]/5 text-muted">
            {$_t("An admin allows it inside the network of this server: {addresses}", {
              values: { addresses: old.inside.join(", ") },
            })}
          </p>
        {/if}
      {/if}
    {/if}
    {#if uses.length}
      <p class="text-[13px]/5 text-muted">
        {$_t("Used by {flows}. A change counts for them at once.", {
          values: { flows: uses.join(", ") },
        })}
      </p>
    {/if}
    {#if problem}
      <Message kind="problem" title={$_t("This was not saved")}>{problem}</Message>
    {/if}
  </form>
  {#snippet footer()}
    {#if old && onremoved}
      <Button
        kind="destructive"
        class="mr-auto"
        disabled={busy || uses.length > 0}
        onclick={() => (asking = true)}>{$_t("Delete")}</Button
      >
    {/if}
    <Button
      onclick={() => {
        open = false;
        onclose();
      }}>{$_t("Cancel")}</Button
    >
    <Button kind="main" type="submit" {form} {busy} disabled={!about}
      >{$_t("Save")}</Button
    >
  {/snippet}
</Drawer>
<DestroyModelModal
  bind:open={asking}
  title={$_t("Delete this connection?")}
  body="No flow uses it. What signs in there is deleted too."
  onDestroy={remove}
/>
