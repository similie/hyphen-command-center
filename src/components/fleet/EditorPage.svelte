<script lang="ts" generics="T extends IEntity & { name: string }">
  import { goto } from "$app/navigation";
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import { Toast } from "$components/toasts";
  import { Button } from "$components/ui";
  import { Columns, Page } from "$layouts";
  import { _t, siteUser, t, UserRoles } from "$lib";
  import type { HyphenModel } from "$lib/api/ellipsies/models/base";
  import { Editing } from "$lib/editing.svelte";
  import type { IEntity } from "@similie/model-connect-entities";
  import type { Snippet } from "svelte";
  import EditProblem from "./EditProblem.svelte";
  /** The page around the fields of one record: its name, saving and deleting. */
  let {
    api,
    record,
    title,
    about,
    back,
    values,
    again,
    role = UserRoles.USER_MANAGER,
    blocked = false,
    deleting,
    onsaved,
    onremoved,
    main,
    side,
  }: {
    api: HyphenModel<T>;
    /** Nothing for a new one. */
    record?: T;
    /** For a new one. */
    title: string;
    about: string;
    back: { href: string; label: string };
    /** What is in the fields now. */
    values: () => Partial<T>;
    again: () => Promise<void>;
    /** Who can change it. */
    role?: UserRoles;
    /** Something typed can't be saved like this. */
    blocked?: boolean;
    /** What happens when it is deleted. Without it, it can't be. */
    deleting?: string;
    onsaved?: (saved: T) => void;
    onremoved?: () => void;
    main: Snippet;
    side: Snippet;
  } = $props();

  const id = $props.id();
  const editable = $derived(($siteUser?.role ?? UserRoles.BLOCKED) >= role);
  const editing = new Editing<T>(api, record);
  let asking = $state(false);
  let leaving = $state(false);

  const save = async (evenSo = false) => {
    const saved = await editing.save(values(), evenSo);
    if (!saved) return;
    // Until the page has read it again, something typed now would be lost.
    leaving = true;
    onsaved?.(saved);
    if (record) await again();
    else await goto(`${back.href}/${saved.id}`);
    leaving = false;
    Toast.success(t("{name} was saved", { values: { name: saved.name } }), 5000);
  };
  const remove = async () => {
    if (!(await editing.remove())) return;
    onremoved?.();
    Toast.success(
      t("{name} was deleted", { values: { name: record!.name } }),
      5000,
    );
    goto(back.href);
  };
</script>

<Page title={record?.name ?? title} {back}>
  {#snippet lead()}{about}{/snippet}
  {#snippet actions()}
    {#if editable}
      {#if record && deleting}
        <Button
          kind="destructive"
          disabled={editing.busy || leaving}
          onclick={() => (asking = true)}>{$_t("Delete")}</Button
        >
      {/if}
      <Button
        kind="main"
        type="submit"
        form={id}
        busy={editing.busy || leaving}
        disabled={blocked}>{$_t("Save")}</Button
      >
    {/if}
  {/snippet}
  <form
    {id}
    onsubmit={(event) => {
      event.preventDefault();
      if (!blocked) save();
    }}
  >
    {#if editing.clash || editing.problem}
      <div class="mb-5"><EditProblem {editing} onsave={() => save(true)} /></div>
    {/if}
    <fieldset class="contents" disabled={!editable || leaving}>
      <Columns {main} {side} />
    </fieldset>
  </form>
</Page>

{#if record && deleting}
  <DestroyModelModal
    bind:open={asking}
    onDestroy={remove}
    title={$_t("Delete {name}?", { values: { name: record.name } })}
    body={deleting}
    btnText="Delete"
  />
{/if}
