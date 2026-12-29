<script lang="ts">
  import { goto } from "$app/navigation";
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import { Toast } from "$components/toasts";
  import { Button, Dialog, Field, Message } from "$components/ui";
  import { _t, FlowModel, t } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { useStudio } from "$lib/flows/studio.svelte";
  /** The name of a flow, what somebody should know about it, and deleting it. */
  let { onclose }: { onclose: () => void } = $props();
  const studio = useStudio();
  let open = $state(true);
  let busy = $state(false);
  let asking = $state(false);
  let problem = $state("");
  let name = $state(studio.flow.name);
  let notes = $state(studio.flow.notes ?? "");
  const form = $props.id();

  const attempt = async (work: () => Promise<unknown>) => {
    busy = true;
    problem = "";
    try {
      await work();
      open = false;
      onclose();
    } catch (error) {
      console.error("Error changing a flow:", error);
      problem = whyNot(error, t("Nothing was changed. Try again in a moment."));
    }
    busy = false;
  };
  const save = (event: SubmitEvent) => {
    event.preventDefault();
    void attempt(() => studio.tell({ name: name.trim(), notes: notes.trim() || null }));
  };
  const remove = () =>
    attempt(async () => {
      studio.stop();
      await new FlowModel().remove(studio.flow.id as string);
      studio.saving = "saved";
      Toast.success(t("{name} is deleted", { values: { name: studio.flow.name } }), 4000);
      await goto("/admin/forwarders/flows");
    });
</script>

<Dialog bind:open keep title={$_t("About this flow")} {onclose}>
  <form id={form} class="grid gap-5" onsubmit={save}>
    <Field label={$_t("Name")}>
      {#snippet children(attributes)}
        <input {...attributes} class="control" required maxlength="100" bind:value={name} />
      {/snippet}
    </Field>
    <Field label={$_t("Notes (optional)")} hint={$_t("What it is for, and whom to ask.")}>
      {#snippet children(attributes)}
        <textarea {...attributes} class="control" rows="4" maxlength="5000" bind:value={notes}
        ></textarea>
      {/snippet}
    </Field>
    {#if problem}
      <Message kind="problem" title={$_t("This was not saved")}>{problem}</Message>
    {/if}
  </form>
  {#snippet footer()}
    <Button
      kind="destructive"
      class="mr-auto"
      disabled={busy}
      onclick={() => (asking = true)}>{$_t("Delete the flow")}</Button
    >
    <Button
      onclick={() => {
        open = false;
        onclose();
      }}>{$_t("Cancel")}</Button
    >
    <Button kind="main" type="submit" {form} {busy}>{$_t("Save")}</Button>
  {/snippet}
</Dialog>
<DestroyModelModal
  bind:open={asking}
  title={$_t("Delete {name}?", { values: { name: studio.flow.name } })}
  body="Its versions go too, and nothing is sent through it any more. This can't be undone."
  onDestroy={remove}
/>
