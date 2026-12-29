<script lang="ts">
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import { Toast } from "$components/toasts";
  import { Button, Choices, Drawer, Field, Message } from "$components/ui";
  import {
    _t,
    ConnectionModel,
    siteUser,
    t,
    UserRoles,
    type IConnection,
    type Service,
  } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { Connecting } from "$lib/flows/connecting.svelte";
  import ConnectionFields from "./ConnectionFields.svelte";
  /** A place that flows send to or ask. */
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

  // svelte-ignore state_referenced_locally
  const old = connection;
  const start = (name?: string) => {
    const service = services.find((one) => one.name === name);
    return service && new Connecting(service, old);
  };
  // svelte-ignore state_referenced_locally
  let draft = $state.raw(
    start(old?.service ?? (services.length === 1 ? services[0].name : "")),
  );
  const about = $derived(draft?.service);
  /** Not for the usual address of a service, which is on the internet. */
  const elsewhere = $derived(
    !!about?.fields?.some(
      ({ key, kind, default: usual }) =>
        kind === "address" && (!usual || (draft!.values[key] ?? usual) !== usual),
    ),
  );
  let inside = $state((old?.inside ?? []).join("\n"));
  let open = $state(true);
  let busy = $state(false);
  let problem = $state("");
  let asking = $state(false);
  const admin = $derived($siteUser?.role === UserRoles.ADMIN);
  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    busy = true;
    problem = "";
    try {
      let saved = await draft!.save();
      const addresses = inside.split(/[\s,]+/).filter(Boolean);
      if (admin && addresses.join() !== (old?.inside ?? []).join())
        saved = await new ConnectionModel().allowInside(saved.id as string, addresses);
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
      await new ConnectionModel().remove(old!.id as string);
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
        value={about?.name ?? ""}
        choices={services.map(({ name, title, about }) => ({
          value: name,
          label: $_t(title),
          about: about && $_t(about),
        }))}
        onchange={(next) => (draft = start(next))}
      />
    {/if}
    {#if draft && about}
      {@const filled = draft}
      <Field
        label={$_t("Name")}
        hint={$_t("How you recognise it in a flow.")}
      >
        {#snippet children(attributes)}
          <input
            {...attributes}
            class="control"
            maxlength="100"
            placeholder={$_t(about.title)}
            bind:value={filled.name}
          />
        {/snippet}
      </Field>
      <ConnectionFields {draft} />

      {#if elsewhere}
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
