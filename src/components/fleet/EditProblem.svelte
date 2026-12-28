<script lang="ts">
  import { Button, Message } from "$components/ui";
  import { _t } from "$lib";
  import type { Editing } from "$lib/editing.svelte";
  /** What went wrong while saving, next to the buttons. */
  let {
    editing,
    onsave,
  }: { editing: Editing<any>; onsave: () => unknown } = $props();
</script>

{#if editing.clash}
  <Message
    kind="warning"
    title={$_t("Someone else changed this while you were editing")}
  >
    {$_t("Open the page again to see their version, or save yours over it.")}
    {#snippet actions()}
      <Button onclick={onsave}>{$_t("Save mine")}</Button>
    {/snippet}
  </Message>
{:else if editing.problem}
  <Message
    kind="problem"
    title={editing.removing
      ? $_t("This was not deleted")
      : $_t("This was not saved")}
  >
    {editing.problem}
  </Message>
{/if}
