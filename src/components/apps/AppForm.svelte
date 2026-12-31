<script lang="ts">
  import { page } from "$app/state";
  import KeyLasts from "$components/agents/KeyLasts.svelte";
  import SitesChoice from "$components/agents/SitesChoice.svelte";
  import ToCopy from "$components/agents/ToCopy.svelte";
  import { Toast } from "$components/toasts";
  import { Button, Choices, Drawer, Field, Message } from "$components/ui";
  import {
    _t,
    AppApi,
    requestProblem,
    RequestError,
    t,
    type AppRight,
    type AppWithKey,
    type ISite,
    type ListedApp,
    type UUID,
  } from "$lib";
  import { KEY_LASTS, LONGEST_NAME } from "$lib/agents";
  import { APP_RIGHTS } from "$lib/apps";
  /** Makes an app, changes one, or gives one another key. */
  let {
    open = $bindable(false),
    app,
    renews = false,
    sites,
    ondone,
  }: {
    open?: boolean;
    /** Without it, it makes a new one. */
    app?: ListedApp;
    /** Only another key, for `app`. */
    renews?: boolean;
    sites: ISite[];
    ondone: () => Promise<unknown>;
  } = $props();
  const id = $props.id();
  /** A program that stops in a year without a word helps nobody. */
  const FOR_GOOD = KEY_LASTS.findIndex(({ days }) => days === null);

  let name = $state("");
  let may = $state<AppRight>("read");
  let about = $state<"all" | "some">("all");
  let chosen = $state<string[]>([]);
  let lasts = $state(FOR_GOOD);
  let busy = $state(false);
  let problem = $state("");
  let made = $state.raw<AppWithKey>();

  let was = false;
  $effect(() => {
    if (open === was) return;
    was = open;
    // It keeps what is on it until it is gone.
    if (!open) return;
    name = app?.name ?? "";
    may = app?.may ?? "read";
    about = app?.sites ? "some" : "all";
    // One that was deleted can't be chosen again.
    chosen = (app?.sites ?? []).filter((one) => sites.some((site) => site.id === one));
    [lasts, problem, made] = [FOR_GOOD, "", undefined];
  });

  /** Where a program finds this install. */
  const address = $derived.by(() => {
    const url = page.data.config?.applicationURL ?? "";
    return URL.canParse(url) ? new URL(url).origin : page.url.origin;
  });
  const save = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    const settings = { name, may, sites: about === "all" ? null : (chosen as UUID[]) };
    const { days } = KEY_LASTS[lasts];
    try {
      if (app && renews) made = await new AppApi().renew(app.uid, days);
      else if (app) {
        await new AppApi().change(app.uid, settings);
        open = false;
        Toast.success(t("Saved. It holds from its next question on"), 4000);
      } else made = await new AppApi().make({ ...settings, days });
      await ondone().catch(() => {});
    } catch (error) {
      const { status, message } = error as RequestError;
      problem = [400, 404, 409].includes(status) ? message : requestProblem(status);
    }
    busy = false;
  };
</script>

<Drawer
  bind:open
  title={made
    ? $_t("The key of {name}", { values: { name: made.app.name } })
    : app
      ? $_t(renews ? "Another key for {name}" : "Change {name}", {
          values: { name: app.name },
        })
      : $_t("Add an app")}
>
  {#if made}
    <div class="grid gap-5">
      <Message kind="warning" title={$_t("Copy the key now")}>
        {$_t(
          "Nobody can read it again, not even an admin. Keep it where the program runs, and never in a web page or in its code.",
        )}
      </Message>
      <ToCopy
        label={$_t("Address")}
        value={address}
        hint={$_t("In the SDK this is the url.")}
      />
      <ToCopy
        label={$_t("Key")}
        value={made.key}
        hint={$_t(
          "In the SDK this is the key. Without the SDK, send it as the header Authorization with the word Bearer in front.",
        )}
      />
    </div>
  {:else}
    <form {id} class="grid gap-5" onsubmit={save}>
      {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
      {#if renews}
        <p>
          {$_t(
            "The key it has now stops at once, so have the program ready. Everything else about the app stays.",
          )}
        </p>
      {:else}
        <p>
          {$_t(
            "It reads devices, readings, highlights and problems, and hears what happens. It never sees people or passwords.",
          )}
        </p>
        <Field
          label={$_t("Name")}
          hint={$_t("To recognise it later, such as the program and where it runs.")}
        >
          {#snippet children(field)}
            <input
              {...field}
              class="control"
              autocomplete="off"
              maxlength={LONGEST_NAME}
              required
              bind:value={name}
            />
          {/snippet}
        </Field>
        <Choices
          legend={$_t("What it may do")}
          bind:value={may}
          choices={APP_RIGHTS.map(({ value, label, about }) => ({
            value,
            label: $_t(label),
            about: $_t(about),
          }))}
        />
        <SitesChoice bind:about bind:chosen places={sites} />
      {/if}
      {#if !app || renews}
        <KeyLasts
          label={$_t("The key works for")}
          hint={$_t("You can end it at any moment.")}
          bind:lasts
        />
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    {#if made}
      <Button kind="main" onclick={() => (open = false)}>{$_t("Done")}</Button>
    {:else}
      <Button onclick={() => (open = false)}>{$_t("Cancel")}</Button>
      <Button
        kind="main"
        type="submit"
        form={id}
        {busy}
        disabled={!renews && about === "some" && !chosen.length}
        >{app && !renews ? $_t("Save") : $_t("Make its key")}</Button
      >
    {/if}
  {/snippet}
</Drawer>
