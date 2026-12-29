<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button, Status, Switch } from "$components/ui";
  import { _t, t } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { RedoOutline, UndoOutline } from "flowbite-svelte-icons";
  import DetailsDialog from "./DetailsDialog.svelte";
  import Modes from "./Modes.svelte";
  import PublishDialog from "./PublishDialog.svelte";
  import VersionsDialog from "./VersionsDialog.svelte";
  /** The name of the flow, what runs, and what can be done with the whole of it. */
  const studio = useStudio();
  let dialog = $state<"" | "publish" | "versions" | "details">("");
  const close = () => (dialog = "");
  const flow = $derived(studio.flow);
  let on = $state(true);
  $effect.pre(() => {
    on = flow.enabled;
  });
  let turning = $state(false);
  const turn = async (enabled: boolean) => {
    turning = true;
    const values = { name: flow.name };
    try {
      await studio.tell({ enabled });
      Toast.success(
        enabled ? t("{name} is on", { values }) : t("{name} is off", { values }),
        4000,
      );
    } catch (error) {
      console.error("Error turning a flow on or off:", error);
      Toast.error(
        whyNot(error, t("{name} was not changed. Try again in a moment.", { values })),
      );
    }
    on = studio.flow.enabled;
    turning = false;
  };
  let checking = $state(false);
  const publish = async () => {
    // The newest drawing counts, not the one of a moment ago.
    const { drawing, chosen, wire } = studio;
    checking = true;
    await studio.look();
    checking = false;
    // Whoever went on working in the meantime stays where they are.
    if (
      studio.drawing !== drawing ||
      studio.chosen !== chosen ||
      studio.wire !== wire
    )
      return;
    if (studio.check.problems.length) return studio.open();
    dialog = "publish";
  };
  const saved = $derived(
    {
      saved: $_t("Saved"),
      waiting: $_t("Saving"),
      saving: $_t("Saving"),
      failed: $_t("Not saved"),
      clash: $_t("Not saved"),
    }[studio.saving],
  );
  const tool =
    "grid size-11 place-items-center rounded-lg border border-hairline bg-raised text-ink hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-45";
</script>

<div
  class="flex flex-none flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-hairline bg-raised px-5 py-2.5"
>
  <div class="min-w-0">
    <a
      href="/admin/forwarders/flows"
      class="inline-flex min-h-6 items-center text-[13px]/5 underline decoration-border-strong underline-offset-4 hover:decoration-ink"
      >{$_t("Flows")}</a
    >
    <div class="flex flex-wrap items-baseline gap-x-3.5 gap-y-0.5">
      <h1 class="min-w-0 text-lg/7! break-words">{flow.name}</h1>
      <Button kind="text" onclick={() => (dialog = "details")}
        >{$_t("Name and notes")}</Button
      >
      <span class="text-[13px]/5">
        {#if !flow.version}
          <Status kind="new">{$_t("Not published yet")}</Status>
        {:else if !flow.enabled}
          <Status kind="new">{$_t("Off")}</Status>
        {:else}
          <Status kind="online"
            >{$_t("Version {number} runs", {
              values: { number: studio.version?.number ?? "" },
            })}</Status
          >
        {/if}
      </span>
      <span
        role="status"
        class="text-[13px]/5 {['failed', 'clash'].includes(studio.saving)
          ? 'text-offline'
          : 'text-muted'}"
        >{flow.version && studio.changed && studio.saving === "saved"
          ? $_t("Saved. Your changes don't run yet.")
          : saved}</span
      >
    </div>
  </div>
  <div class="flex flex-wrap items-center gap-2.5">
    <Modes />
    {#if flow.version}
      <div class="mx-1.5">
        <Switch
          label={$_t("On")}
          disabled={turning}
          bind:checked={on}
          onchange={turn}
        />
      </div>
    {/if}
    {#if studio.mode !== "live"}
      <div class="flex gap-1.5" role="group" aria-label={$_t("Changes")}>
        <button
          type="button"
          class={tool}
          title={$_t("Undo")}
          aria-label={$_t("Undo")}
          disabled={!studio.canUndo}
          onclick={() => studio.undo()}
          ><UndoOutline class="size-[18px]" aria-hidden="true" /></button
        >
        <button
          type="button"
          class={tool}
          title={$_t("Redo")}
          aria-label={$_t("Redo")}
          disabled={!studio.canRedo}
          onclick={() => studio.redo()}
          ><RedoOutline class="size-[18px]" aria-hidden="true" /></button
        >
      </div>
    {/if}
    {#if flow.version}
      <Button onclick={() => (dialog = "versions")}>{$_t("Versions")}</Button>
    {/if}
    <Button
      kind="main"
      busy={checking}
      disabled={!studio.editable || !studio.changed}
      onclick={publish}>{$_t("Publish")}</Button
    >
  </div>
</div>

{#if dialog === "publish"}<PublishDialog onclose={close} />{/if}
{#if dialog === "versions"}<VersionsDialog onclose={close} />{/if}
{#if dialog === "details"}<DetailsDialog onclose={close} />{/if}
