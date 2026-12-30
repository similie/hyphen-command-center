<script lang="ts">
  import { page } from "$app/state";
  import { Toast } from "$components/toasts";
  import { Button, Choices, Field, Message, Panel, Switch } from "$components/ui";
  import { Columns, Page } from "$layouts";
  import { _t, siteConfig, SiteConfigApi, t, UserRoles, type SiteConfig } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { ROLE_ABOUT, ROLE_NAMES } from "$lib/roles";
  import { newValues, settingsOf } from "$lib/site-settings";
  import { untrack } from "svelte";
  /** What is the same for everyone in this install. */
  const id = $props.id();
  // As the server sent them with this page. The store may be older.
  let now = $state.raw(untrack(() => page.data.config as SiteConfig));
  let values = $state(untrack(() => settingsOf(now)));
  let busy = $state(false);
  let problem = $state("");
  const changed = $derived(newValues(now, values));

  const save = async () => {
    busy = true;
    problem = "";
    try {
      const saved = await new SiteConfigApi().update(changed, { id: now.id });
      siteConfig.set(saved);
      now = saved;
      values = settingsOf(saved);
      Toast.success(t("The settings were saved"), 5000);
    } catch (error) {
      console.error("Error saving the settings:", error);
      problem = whyNot(error, t("Nothing was saved. Try again in a moment."));
    } finally {
      busy = false;
    }
  };

  const roles = $derived(
    [UserRoles.GUEST, UserRoles.USER].map((role) => ({
      value: role,
      label: $_t(ROLE_NAMES[role]),
      about: $_t(ROLE_ABOUT[role]),
    })),
  );
</script>

<Page title={$_t("Settings")}>
  {#snippet lead()}
    {$_t("The same for everyone here. Your own colours, times and units are in")}
    <a class="link" href="/profile">{$_t("your account")}</a>.
  {/snippet}
  {#snippet actions()}
    <Button
      kind="main"
      type="submit"
      form={id}
      {busy}
      disabled={!Object.keys(changed).length}>{$_t("Save")}</Button
    >
  {/snippet}
  <form
    {id}
    onsubmit={(event) => {
      event.preventDefault();
      save();
    }}
  >
    {#if problem}
      <div class="mb-5">
        <Message kind="problem" title={$_t("This was not saved")}>{problem}</Message>
      </div>
    {/if}
    <Columns>
      {#snippet main()}
        <Panel title={$_t("This install")}>
          <div class="grid gap-5">
            <Field label={$_t("Name")} hint={$_t("At the top of every page and in emails")}>
              {#snippet children(attributes)}
                <input {...attributes} class="control" required maxlength="64" bind:value={values.siteName} />
              {/snippet}
            </Field>
            <Field
              label={$_t("Address of Command Center")}
              hint={$_t("Links in emails start with it, and agents sign in there. If it is wrong, neither works.")}
            >
              {#snippet children(attributes)}
                <input {...attributes} class="control" type="url" required maxlength="128" bind:value={values.applicationURL} />
              {/snippet}
            </Field>
            <Field
              label={$_t("Address of the API")}
              hint={$_t("Devices get new firmware from it over the air, so it has to be reachable from where they are.")}
            >
              {#snippet children(attributes)}
                <input {...attributes} class="control" type="url" required maxlength="128" bind:value={values.applicationApi} />
              {/snippet}
            </Field>
          </div>
        </Panel>
        <Panel title={$_t("Signing in")}>
          <div class="grid gap-5">
            <Switch
              label={$_t("Ask for a code from their email")}
              hint={$_t("For everyone, each time they sign in. Nobody gets in while email doesn't work.")}
              bind:checked={values.twoFactorAuth}
            />
            <Switch
              label={$_t("People can ask for an account themselves")}
              hint={$_t("Otherwise only somebody you invite can join.")}
              bind:checked={values.publicSite}
            />
            {#if values.publicSite}
              <Choices
                legend={$_t("What they are when they join")}
                choices={roles}
                value={values.defaultRole}
                onchange={(role) => (values.defaultRole = role)}
              />
            {/if}
          </div>
        </Panel>
      {/snippet}
      {#snippet side()}
        <Panel title={$_t("Map")}>
          <Field
            label={$_t("Where the map comes from")}
            hint={$_t("An address in the OpenMapTiles format. Empty for OpenFreeMap, which is free and needs no key.")}
          >
            {#snippet children(attributes)}
              <input
                {...attributes}
                class="control"
                type="url"
                maxlength="512"
                placeholder="https://tiles.openfreemap.org/planet"
                bind:value={values.mapSource}
              />
            {/snippet}
          </Field>
        </Panel>
        <Panel title={$_t("Logo")}>
          <div class="grid gap-5">
            <Field label={$_t("By day")} hint={$_t("The address of a picture. Empty for the mark of Hyphen.")}>
              {#snippet children(attributes)}
                <input {...attributes} class="control" maxlength="512" bind:value={values.logo} />
              {/snippet}
            </Field>
            <Field label={$_t("At night")} hint={$_t("Empty for the same one")}>
              {#snippet children(attributes)}
                <input {...attributes} class="control" maxlength="512" bind:value={values.logoAtNight} />
              {/snippet}
            </Field>
          </div>
        </Panel>
      {/snippet}
    </Columns>
  </form>
</Page>
