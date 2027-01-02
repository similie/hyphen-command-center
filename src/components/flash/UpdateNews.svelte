<script lang="ts">
  import { Button, Message } from "$components/ui";
  import { _t } from "$lib";
  import type { DeviceUpdate } from "$lib/device-update.svelte";
  import UpdateState from "./UpdateState.svelte";
  /** On the page of a device, for whoever closed the window of an update or comes back to it. */
  let {
    name,
    update,
    onshow,
  }: { name: string; update: DeviceUpdate; onshow: () => void } = $props();
</script>

{#snippet show()}
  <Button onclick={onshow}>{$_t("Show the update")}</Button>
{/snippet}

{#if update.stage}
  <div class="mb-5">
    {#if update.runs}
      <section
        aria-label={$_t("New firmware is on its way")}
        class="grid gap-3 rounded-lg border border-l-2 border-hairline bg-raised px-4 py-3.5 {update.held
          ? 'border-l-warn'
          : 'border-l-on'}"
      >
        <p class="font-medium">{$_t("New firmware is on its way")}</p>
        <div class="grid gap-2 text-sm/[22px]"><UpdateState {update} /></div>
        <div>{@render show()}</div>
      </section>
    {:else if update.stage === "done"}
      <Message title={$_t("{name} is updated", { values: { name } })}>
        {$_t("It runs the new firmware and is back online.")}
        {#snippet actions()}
          <Button onclick={update.forget}>{$_t("Close")}</Button>
        {/snippet}
      </Message>
    {:else}
      <Message
        kind={update.stage === "failed" ? "problem" : "warning"}
        title={update.stage === "failed"
          ? $_t("The update did not finish")
          : $_t("Nobody knows how the update ended")}
        actions={show}
      />
    {/if}
  </div>
{/if}
