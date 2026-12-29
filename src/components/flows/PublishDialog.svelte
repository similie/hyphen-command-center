<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button, Dialog, Message, Switch } from "$components/ui";
  import { _t, t } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { stepOf } from "$lib/flows/drawing";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { nameOf, problemWords } from "$lib/flows/words";
  /** From here on messages go through what is drawn. */
  let { onclose }: { onclose: () => void } = $props();
  const studio = useStudio();
  let open = $state(true);
  let busy = $state(false);
  let problem = $state("");
  // It was turned off on purpose once, but publishing usually means "now".
  let on = $state(true);
  const off = $derived(!studio.flow.enabled);
  const warnings = $derived(studio.check.warnings);
  const running = $derived(studio.version?.number);

  const publish = async () => {
    busy = true;
    problem = "";
    if (await studio.publish()) {
      try {
        if (off && on) await studio.tell({ enabled: true });
        Toast.success(
          t("Version {number} is published", {
            values: { number: studio.version?.number ?? "" },
          }),
          4000,
        );
        open = false;
        onclose();
      } catch (error) {
        console.error("Error turning a flow on:", error);
        problem = whyNot(error, t("It is published, but it is still off. Turn it on at the top."));
      }
    } else
      problem =
        studio.problem ||
        t("Somebody else changed this flow. Close this, and choose which one to keep.");
    busy = false;
  };
</script>

<Dialog bind:open title={$_t("Publish this flow?")} {onclose}>
  <div class="grid gap-4">
    <p>
      {$_t("New messages go through it from now on.")}
      {#if running}
        {$_t("Version {number} stops, and you can go back to it under Versions.", {
          values: { number: running },
        })}
      {/if}
    </p>
    {#if warnings.length}
      <Message kind="warning" title={$_t("Look at this first")}>
        <ul class="grid gap-1">
          {#each warnings as warning, i (i)}
            <li>
              {#if warning.step && stepOf(studio.shown, warning.step)}{nameOf(
                  studio.shown,
                  warning.step,
                )}:
              {/if}{problemWords(warning)}
            </li>
          {/each}
        </ul>
      </Message>
    {/if}
    {#if off}
      <Switch
        label={$_t("Turn it on")}
        hint={$_t("This flow is off now.")}
        bind:checked={on}
      />
    {/if}
    {#if problem}
      <Message kind="problem" title={$_t("This was not published")}>{problem}</Message>
    {/if}
  </div>
  {#snippet footer()}
    <Button
      onclick={() => {
        open = false;
        onclose();
      }}>{$_t("Cancel")}</Button
    >
    <Button kind="main" {busy} onclick={publish}>{$_t("Publish")}</Button>
  {/snippet}
</Dialog>
