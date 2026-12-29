<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import Loaded from "$components/fleet/Loaded.svelte";
  import LostDialog from "$components/flows/LostDialog.svelte";
  import LostRow from "$components/flows/LostRow.svelte";
  import DestroyModelModal from "$components/models/destroy/DestroyModelModal.svelte";
  import { Toast } from "$components/toasts";
  import { Button, EmptyState, Panel } from "$components/ui";
  import { Page } from "$layouts";
  import { _t, ConnectionModel, FlowModel, t, type FlowLost, type LostChoice } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { messageWords } from "$lib/flows/states";
  import { currentLink } from "$lib/navigation";
  /** Everything that a flow gave up on. It stays here until somebody does something about it. */
  const api = new FlowModel();
  const tabs = $derived(
    currentLink(page.url.pathname)?.tabs?.map((tab) => ({ ...tab, label: $_t(tab.label) })),
  );
  const flow = $derived(page.url.searchParams.get("flow") ?? undefined);
  const step = $derived((flow && page.url.searchParams.get("step")) || undefined);

  let pages = 1;
  const load = async () => {
    const [flows, connections, counts] = await Promise.all([
      new FlowModel().find().sort({ name: "ASC" }).fetch(),
      new ConnectionModel().all(),
      api.allLive(),
    ]);
    const lost: FlowLost[] = [];
    let more = true;
    for (let i = 0; i < pages && more; i++) {
      const found = await api.lost({ flow, step }, lost.at(-1));
      lost.push(...found.lost);
      more = found.more;
    }
    const all = flow
      ? (counts[flow]?.failed ?? 0)
      : Object.values(counts).reduce((sum, { failed }) => sum + failed, 0);
    return { lost, more, flows, connections, counts, all };
  };

  let chosen = $state.raw<FlowLost>();
  let dropping = $state(false);
  let busy = $state(false);
  const only = ({ kind, id }: FlowLost): LostChoice =>
    kind === "delivery" ? { deliveries: [id] } : { runs: [id] };
  /** Not what comes on the list after somebody read it. */
  const everything = ([newest]: FlowLost[]): LostChoice => ({
    until: newest.at,
    ...(flow && { flow }),
    ...(step && { step }),
  });
  const attempt = async (work: () => Promise<unknown>, again: () => Promise<void>) => {
    busy = true;
    try {
      await work();
      chosen = undefined;
    } catch (error) {
      console.error("Error changing the list of lost messages:", error);
      Toast.error(whyNot(error, t("Nothing was changed. Try again in a moment.")));
    }
    await again();
    busy = false;
  };
  const send = (which: LostChoice, again: () => Promise<void>) =>
    attempt(async () => {
      const { count, anew, left } = await api.again(which);
      if (anew)
        Toast.success(
          t("{count, plural, one {# message goes} other {# messages go}} through the changed flow, only to where it didn't arrive", {
            values: { count: anew },
          }),
          5000,
        );
      if (count > anew)
        Toast.success(
          t("{count, plural, one {# message goes on where it stopped} other {# messages go on where they stopped}}", {
            values: { count: count - anew },
          }),
          5000,
        );
      if (left)
        Toast.warning(
          t("{count, plural, one {# message} other {# messages}} can't go on, because the step is gone. You can send past messages from the live view of the flow.", {
            values: { count: left },
          }),
          8000,
        );
    }, again);
  const drop = (which: LostChoice, again: () => Promise<void>) =>
    attempt(async () => {
      const { count } = await api.drop(which);
      Toast.success(
        t("{messages} taken off the list", { values: { messages: messageWords(count) } }),
        4000,
      );
    }, again);
  const show = (id: string) => {
    pages = 1;
    void goto(id ? `?flow=${id}` : page.url.pathname, { keepFocus: true, noScroll: true });
  };
</script>

<Page title={$_t("Not delivered")} {tabs}>
  {#snippet lead()}
    {$_t(
      "Every destination tries again by itself first. What still didn't get through waits here, until you send it again or take it off the list.",
    )}
  {/snippet}
  {#key `${flow} ${step}`}
    <Loaded {load}>
      {#snippet children({ lost, more, flows, connections, counts, all }, again)}
        <div class="grid gap-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-3">
              <select
                class="control w-auto! max-w-full"
                aria-label={$_t("Flow")}
                value={flow ?? ""}
                onchange={(event) => show(event.currentTarget.value)}
              >
                <option value="">{$_t("All flows")}</option>
                {#each flows as { id, name } (id)}
                  {@const failed = counts[id as string]?.failed ?? 0}
                  <option value={id}>{failed ? `${name} (${failed})` : name}</option>
                {/each}
              </select>
              {#if step}
                <p class="text-[13px]/5 text-muted">{$_t("Only one step of this flow.")}</p>
                <Button kind="text" onclick={() => show(flow!)}>{$_t("All its steps")}</Button>
              {/if}
            </div>
            {#if lost.length > 1}
              <div class="flex flex-wrap gap-2.5">
                <Button disabled={busy} onclick={() => (dropping = true)}
                  >{$_t("Take all off the list")}</Button
                >
                <Button kind="main" {busy} onclick={() => send(everything(lost), again)}
                  >{step
                    ? $_t("Send all again")
                    : $_t("Send all {count} again", { values: { count: all } })}</Button
                >
              </div>
            {/if}
          </div>
          <Panel flush>
            {#if lost.length}
              <ul class="divide-y divide-hairline">
                {#each lost as one (one.id)}
                  <LostRow
                    {one}
                    {connections}
                    {busy}
                    onagain={() => send(only(one), again)}
                    onlook={() => (chosen = one)}
                  />
                {/each}
              </ul>
            {:else}
              <EmptyState
                title={$_t("Everything got through")}
                text={$_t("When another system can't be reached for a long time, you find the messages here.")}
              />
            {/if}
          </Panel>
          {#if more}
            <div>
              <Button
                onclick={() => {
                  pages++;
                  void again();
                }}>{$_t("Show older ones")}</Button
              >
            </div>
          {/if}
        </div>
        {#if chosen}
          {@const one = chosen}
          <LostDialog
            {one}
            {busy}
            onagain={() => send(only(one), again)}
            ondrop={() => drop(only(one), again)}
            onclose={() => (chosen = undefined)}
          />
        {/if}
        <DestroyModelModal
          bind:open={dropping}
          title={$_t("Take all off the list?")}
          body="They will not be sent, and you can't get them back on this list. The messages of your devices stay stored."
          btnText={$_t("Take off the list")}
          onDestroy={() => drop(everything(lost), again)}
        />
      {/snippet}
    </Loaded>
  {/key}
</Page>
