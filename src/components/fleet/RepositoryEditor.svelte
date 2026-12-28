<script lang="ts">
  import { Field, Panel } from "$components/ui";
  import {
    _t,
    SourceRepository,
    UserRoles,
    type IDeviceProfile,
    type ISourceRepository,
  } from "$lib";
  import { objectOf, rowsOf, twiceIn } from "$lib/profiles";
  import EditorPage from "./EditorPage.svelte";
  import Pairs from "./Pairs.svelte";
  /** Where firmware comes from, and how it is built. */
  let {
    repository,
    profiles,
    again,
  }: {
    repository?: ISourceRepository;
    /** Those that are built from it. */
    profiles: IDeviceProfile[];
    again: () => Promise<void>;
  } = $props();
  let name = $state(repository?.name ?? "");
  let url = $state(repository?.url ?? "");
  let branch = $state(repository?.branch ?? "main");
  let containerName = $state(repository?.containerName ?? "");
  let buildPath = $state(repository?.buildPath ?? "");
  let sshKey = $state("");
  let meta = $state(rowsOf(repository?.meta));

  const values = (): Partial<ISourceRepository> => ({
    name: name.trim(),
    url: url.trim(),
    branch: branch.trim(),
    containerName: containerName.trim(),
    buildPath: buildPath.trim(),
    meta: objectOf($state.snapshot(meta)),
    // The saved key never comes back, so an empty field isn't a change.
    ...((sshKey.trim() || !repository) && { sshKey: sshKey.trim() }),
  });
</script>

<EditorPage
  api={new SourceRepository()}
  record={repository}
  role={UserRoles.ADMIN}
  title={$_t("Add a repository")}
  about={$_t(
    "Only an admin can change this, because it decides what goes into the firmware.",
  )}
  back={{ href: "/admin/devices/firmware", label: $_t("Firmware repositories") }}
  {values}
  {again}
  blocked={!!twiceIn(meta).length}
  deleting={profiles.length
    ? undefined
    : $_t("No profile uses it. Devices keep the firmware they have.")}
>
  {#snippet main()}
    <Panel title={$_t("Source")}>
      <div class="grid gap-5">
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
        <Field
          label={$_t("Git address")}
          hint={$_t("Use the SSH address for a private repository.")}
        >
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control font-mono"
              required
              autocapitalize="off"
              spellcheck="false"
              bind:value={url}
            />
          {/snippet}
        </Field>
        <Field label={$_t("Branch")}>
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control font-mono"
              required
              autocapitalize="off"
              spellcheck="false"
              bind:value={branch}
            />
          {/snippet}
        </Field>
        <Field
          label={$_t("SSH key, for a private repository")}
          hint={repository
            ? $_t("A saved key is never shown. Leave this empty to keep it.")
            : $_t("Use a key that can only read this repository.")}
        >
          {#snippet children(attributes)}
            <textarea
              {...attributes}
              class="control font-mono"
              rows="5"
              autocapitalize="off"
              autocomplete="off"
              spellcheck="false"
              bind:value={sshKey}
            ></textarea>
          {/snippet}
        </Field>
      </div>
    </Panel>
  {/snippet}
  {#snippet side()}
    <Panel title={$_t("Build")}>
      <div class="grid gap-5">
        <Field
          label={$_t("Docker image")}
          hint={$_t("What builds it, with PlatformIO inside.")}
        >
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control font-mono"
              required
              autocapitalize="off"
              spellcheck="false"
              bind:value={containerName}
            />
          {/snippet}
        </Field>
        <Field label={$_t("Folder for the build")}>
          {#snippet children(attributes)}
            <input
              {...attributes}
              class="control font-mono"
              required
              autocapitalize="off"
              spellcheck="false"
              bind:value={buildPath}
            />
          {/snippet}
        </Field>
      </div>
    </Panel>
    <Panel title={$_t("Extra values")}>
      <Pairs
        bind:rows={meta}
        names={$_t("Name")}
        values={$_t("Value")}
        add={$_t("Add a value")}
        required
      />
    </Panel>
    <Panel title={$_t("Used by")}>
      {#if profiles.length}
        <ul class="grid gap-1.5">
          {#each profiles as one (one.id)}
            <li>
              <a class="link" href="/admin/devices/{one.id}">{one.name}</a>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="text-muted">{$_t("No profile uses it")}</p>
      {/if}
    </Panel>
  {/snippet}
</EditorPage>
