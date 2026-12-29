<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button, Status, Switch } from "$components/ui";
  import {
    _t,
    clock,
    FlowModel,
    t,
    type IConnection,
    type FlowSummary,
    type IFlow,
    type IFlowVersion,
  } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { worksLike } from "$lib/flows/drawing";
  import { startWords, type Around } from "$lib/flows/words";
  import { messageWords } from "$lib/flows/states";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** One flow in the list: what comes in, where it goes, and whether it runs. */
  let {
    flow,
    version,
    counts,
    connections,
    places,
    onchanged,
  }: {
    flow: IFlow;
    /** What runs. */
    version?: IFlowVersion;
    /** The last 24 hours. */
    counts?: FlowSummary;
    connections: IConnection[];
    places: Around["places"];
    onchanged: () => Promise<unknown>;
  } = $props();

  const shown = $derived(version?.document ?? flow.draft);
  const targets = $derived([
    ...new Set(
      shown.steps
        .filter(({ kind }) => kind === "send")
        .flatMap(
          ({ settings }) =>
            connections.find(({ id }) => id === settings.connection)?.name ?? [],
        ),
    ),
  ]);
  let busy = $state(false);
  let on = $state(false);
  $effect.pre(() => {
    on = flow.enabled;
  });
  const turn = async (enabled: boolean) => {
    busy = true;
    const values = { name: flow.name };
    try {
      await new FlowModel().put(flow.id as string, { enabled });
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
    await onchanged();
    on = flow.enabled;
    busy = false;
  };
</script>

{#snippet part(words: string)}
  <span
    class="max-w-full rounded-lg border border-hairline px-3 py-1.5 text-[13px]/5 font-medium break-words"
    >{words}</span
  >
{/snippet}

<li class="item">
  <div class="min-w-0">
    <h2>{flow.name}</h2>
    <p class="flex flex-wrap items-center gap-x-3 text-[13px]/5 text-muted">
      {#if !version}
        <Status kind="new">{$_t("Not published yet")}</Status>
      {:else if !flow.enabled}
        <Status kind="new">{$_t("Off")}</Status>
      {:else}
        <Status kind="online"
          >{$_t("Version {number} runs", { values: { number: version.number } })}</Status
        >
      {/if}
      {#if version && !worksLike(flow.draft, version.document)}
        <span>{$_t("It has changes that don't run yet")}</span>
      {:else if flow.updatedAt}
        <span
          >{$_t("Changed {ago}", {
            values: { ago: ago(flow.updatedAt, $clock, $locale ?? undefined) },
          })}</span
        >
      {/if}
    </p>
    <div class="mt-2.5 flex flex-wrap items-center gap-1.5">
      {@render part(startWords(shown, { places, connections }))}
      {#if shown.steps.length > targets.length}
        <span aria-hidden="true" class="h-px w-4 bg-border-strong"></span>
        <span class="text-[13px]/5 text-muted"
          >{$_t("{count, plural, one {# step} other {# steps}}", {
            values: { count: shown.steps.length },
          })}</span
        >
      {/if}
      {#if targets.length}
        <span aria-hidden="true" class="h-px w-4 bg-border-strong"></span>
        {#each targets as target (target)}{@render part(target)}{/each}
      {/if}
    </div>
    {#if version && counts && (counts.came || counts.sent || counts.failed || counts.trying)}
      <p class="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]/5 text-muted">
        <a
          class="underline decoration-border-strong underline-offset-4 hover:text-ink hover:decoration-ink"
          href="/admin/forwarders/flows/{flow.id}?view=live"
          >{$_t("{came} came in and {sent} sent in the last 24 hours", {
            values: { came: messageWords(counts.came), sent: counts.sent },
          })}</a
        >
        {#if counts.trying}
          <Status kind="attention"
            >{$_t("{count, plural, one {# is tried again} other {# are tried again}}", {
              values: { count: counts.trying },
            })}</Status
          >
        {/if}
        {#if counts.failed}
          <a
            class="underline decoration-border-strong underline-offset-4 hover:decoration-ink"
            href="/admin/forwarders/lost?flow={flow.id}"
            ><Status kind="offline"
              >{$_t("{count, plural, one {# not delivered} other {# not delivered}}", {
                values: { count: counts.failed },
              })}</Status
            ></a
          >
        {/if}
      </p>
    {/if}
    {#if flow.notes}
      <p class="mt-2 line-clamp-2 max-w-[62ch] text-[13px]/5 text-muted">{flow.notes}</p>
    {/if}
  </div>
  <div class="flex items-center gap-3.5">
    <Button href="/admin/forwarders/flows/{flow.id}"
      >{$_t("Open")}<span class="sr-only">&nbsp;{flow.name}</span></Button
    >
    {#if version}
      <Switch
        label={$_t("{name} is on", { values: { name: flow.name } })}
        hideLabel
        disabled={busy}
        bind:checked={on}
        onchange={turn}
      />
    {/if}
  </div>
</li>
