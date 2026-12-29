<script lang="ts">
  import { goto } from "$app/navigation";
  import { Button, Dialog, Field, Message } from "$components/ui";
  import { _t, FlowModel, t } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { emptyDrawing } from "$lib/flows/drawing";
  let { onclose }: { onclose: () => void } = $props();
  let open = $state(true);
  let busy = $state(false);
  let problem = $state("");
  let name = $state("");
  const form = $props.id();
  const create = async (event: SubmitEvent) => {
    event.preventDefault();
    busy = true;
    problem = "";
    try {
      const flow = await new FlowModel().put(undefined, {
        name: name.trim(),
        draft: emptyDrawing(),
      });
      await goto(`/admin/forwarders/flows/${flow.id}`);
    } catch (error) {
      console.error("Error creating a flow:", error);
      problem = whyNot(error, t("Nothing was changed. Try again in a moment."));
      busy = false;
    }
  };
</script>

<Dialog bind:open keep title={$_t("Create a flow")} {onclose}>
  <form id={form} class="grid gap-5" onsubmit={create}>
    <Field label={$_t("Name")} hint={$_t("What it does, such as \"Weather to the archive\".")}>
      {#snippet children(attributes)}
        <input {...attributes} class="control" required maxlength="100" bind:value={name} />
      {/snippet}
    </Field>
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
    <Button kind="main" type="submit" {form} {busy}>{$_t("Create and draw")}</Button>
  {/snippet}
</Dialog>
