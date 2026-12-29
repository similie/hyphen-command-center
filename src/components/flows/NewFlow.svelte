<script lang="ts">
  import { goto } from "$app/navigation";
  import { Button, Choices, Dialog, Field, Message } from "$components/ui";
  import {
    _t,
    FlowModel,
    t,
    type FlowTemplate,
    type IConnection,
    type Service,
  } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { Connecting } from "$lib/flows/connecting.svelte";
  import { emptyDrawing } from "$lib/flows/drawing";
  import { hostOf } from "$lib/flows/services";
  import { drawingFrom, freeName, servicesIn } from "$lib/flows/templates";
  import ConnectionFields from "./ConnectionFields.svelte";
  /** An empty drawing, or one that only needs to know how to sign in. */
  let {
    templates = [],
    services = [],
    connections = [],
    names = [],
    onclose,
  }: {
    templates?: FlowTemplate[];
    services?: Service[];
    connections?: IConnection[];
    /** Of the flows there are. */
    names?: string[];
    onclose: () => void;
  } = $props();

  let open = $state(true);
  let busy = $state(false);
  let problem = $state("");
  let name = $state("");
  let chosen = $state("");
  const template = $derived(templates.find((one) => one.name === chosen));
  const usual = $derived(template ? freeName($_t(template.title), names) : "");

  /** Where a template sends to: a connection there is, or a new one. */
  class Place {
    public use = $state("");
    public readonly service: Service;
    public readonly draft: Connecting;
    public constructor(service: Service) {
      this.service = service;
      this.draft = new Connecting(
        service,
        undefined,
        freeName(service.title, all.map((one) => one.name)),
      );
      this.use = String(this.usable[0]?.id ?? "");
    }
    public get usable() {
      return all.filter((one) => one.service === this.service.name);
    }
  }
  let made = $state.raw<IConnection[]>([]);
  const all = $derived([...connections, ...made]);
  let places = $state.raw<Place[]>([]);
  const choose = (next: string) => {
    chosen = next;
    problem = "";
    const wanted = template ? servicesIn(template) : [];
    places = services
      .filter((service) => wanted.includes(service.name))
      .map((service) => new Place(service));
  };

  const form = $props.id();
  const create = async (event: SubmitEvent) => {
    event.preventDefault();
    busy = true;
    problem = "";
    try {
      for (const place of places) {
        if (place.use) continue;
        const saved = await place.draft.save();
        // It is there now, also when something goes wrong after this.
        made = [...made, saved];
        place.use = saved.id as string;
      }
      const uses = places.map(({ service, use }) => [service.name, use]);
      const flow = await new FlowModel().put(undefined, {
        name: name.trim() || usual,
        ...(template?.notes && { notes: t(template.notes) }),
        draft: template
          ? drawingFrom(template, Object.fromEntries(uses))
          : emptyDrawing(),
      });
      await goto(
        `/admin/forwarders/flows/${flow.id}${template ? "?view=try" : ""}`,
      );
    } catch (error) {
      console.error("Error creating a flow:", whyNot(error, "no answer"));
      problem = whyNot(
        error,
        made.length
          ? t("The connection is saved, but the flow isn't. Try again in a moment.")
          : t("Nothing was changed. Try again in a moment."),
      );
      busy = false;
    }
  };
</script>

<Dialog bind:open keep title={$_t("Create a flow")} {onclose}>
  <form id={form} class="grid gap-5" onsubmit={create} autocomplete="off">
    {#if templates.length}
      <Choices
        legend={$_t("Start with")}
        value={chosen}
        choices={[
          {
            value: "",
            label: $_t("An empty drawing"),
            about: $_t("You add the steps yourself"),
          },
          ...templates.map(({ name, title, about }) => ({
            value: name,
            label: $_t(title),
            about: about && $_t(about),
          })),
        ]}
        onchange={choose}
      />
    {/if}
    <Field
      label={$_t("Name")}
      hint={template ? "" : $_t("What it does, such as \"Weather to the archive\".")}
    >
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control"
          required={!template}
          maxlength="100"
          placeholder={usual}
          bind:value={name}
        />
      {/snippet}
    </Field>
    {#each places as place (place.service.name)}
      {@const { service, draft, usable } = place}
      {@const host = hostOf(service, draft)}
      <section class="grid gap-5 border-t border-hairline pt-5">
        <div>
          <h3 class="text-sm! font-medium!">
            {$_t("Connection to {name}", { values: { name: $_t(service.title) } })}
          </h3>
          {#if host}<code class="text-[13px]/5 break-all text-muted">{host}</code>{/if}
        </div>
        {#if usable.length}
          <Field label={$_t("Connection")}>
            {#snippet children(attributes)}
              <select {...attributes} class="control" bind:value={place.use}>
                {#each usable as one (one.id)}
                  <option value={one.id}>{one.name}</option>
                {/each}
                <option value="">{$_t("New connection")}</option>
              </select>
            {/snippet}
          </Field>
        {/if}
        {#if !place.use}<ConnectionFields {draft} />{/if}
      </section>
    {/each}
    {#if template}
      <p class="text-[13px]/5 text-muted">
        {$_t("You can change everything afterwards. Nothing is sent until you publish it.")}
      </p>
    {/if}
    {#if problem}
      <Message kind="problem" title={$_t("This was not saved")}>{problem}</Message>
    {/if}
  </form>
  {#snippet footer()}
    <Button
      onclick={() => {
        open = false;
        onclose();
      }}>{$_t("Cancel")}</Button
    >
    <Button kind="main" type="submit" {form} {busy}
      >{template ? $_t("Create and try") : $_t("Create and draw")}</Button
    >
  {/snippet}
</Dialog>
