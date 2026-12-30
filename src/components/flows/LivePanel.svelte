<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button } from "$components/ui";
  import { _t, clock, FlowModel, t } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { messageWords, writes } from "$lib/flows/states";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  import Log from "./Log.svelte";
  import PastDialog from "./PastDialog.svelte";
  import Period from "./Period.svelte";
  /** What goes through the whole flow, and what somebody has to look at. */
  const studio = useStudio();
  const live = $derived(studio.live);
  const now = $derived(live.now);
  const sum = (what: "sent" | "failed" | "trying" | "held") =>
    Object.values(now?.steps ?? {}).reduce((all, step) => all + step[what], 0);
  const failed = $derived(sum("failed"));
  let choosing = $state(false);
  let stopping = $state(false);
  const stop = async (past: string) => {
    stopping = true;
    try {
      await new FlowModel().stopPast(studio.flow.id as string, past);
      Toast.success(t("Stopped. The rest is not sent."), 5000);
      await live.look();
    } catch (error) {
      console.error("Error stopping past messages:", error);
      Toast.error(whyNot(error, t("Nothing was changed. Try again in a moment.")));
    }
    stopping = false;
  };
</script>

<div class="grid gap-1">
  <h2 tabindex="-1" data-settings class="outline-none">
    {$_t("Version {number}", { values: { number: studio.version?.number ?? "" } })}
  </h2>
  <p class="text-[13px]/5 text-muted">
    {!studio.flow.enabled
      ? $_t("The flow is off, so no messages go through it now.")
      : studio.changed
        ? $_t("This is what runs. Your changes come after you publish them.")
        : $_t("This is what runs. The numbers follow by themselves.")}
  </p>
</div>
<Period />
{#if live.failed}
  <p class="text-[13px]/5 text-warn" role="alert">
    {$_t("The numbers did not load. The flow itself is not affected.")}
  </p>
{/if}
{#if now}
  <dl class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-sm">
    <dt class="text-muted">{$_t("Came in")}</dt>
    <dd class="tabular-nums">{messageWords(now.came)}</dd>
    <dt class="text-muted">{$_t("Sent")}</dt>
    <dd class="tabular-nums">{messageWords(sum("sent"))}</dd>
    {#if sum("trying")}
      <dt class="text-warn">{$_t("Tried again soon")}</dt>
      <dd class="tabular-nums">{messageWords(sum("trying"))}</dd>
    {/if}
    {#if sum("held")}
      <dt class="text-muted">{$_t("Wait in a step now")}</dt>
      <dd class="tabular-nums">{messageWords(sum("held"))}</dd>
    {/if}
  </dl>
  {#if failed}
    <div class="grid gap-3 rounded-lg border border-offline px-3 py-3 text-sm/[22px]">
      <p>
        {$_t("{count, plural, one {# message didn't get through.} other {# messages didn't get through.}}", {
          values: { count: failed },
        })}
      </p>
      <div>
        <Button href="/admin/forwarders/lost?flow={studio.flow.id}">{$_t("See which")}</Button>
      </div>
    </div>
  {:else}
    <p class="text-[13px]/5 text-muted">{$_t("Everything got through so far.")}</p>
  {/if}
{/if}
{#if studio.shown.steps.some(writes)}<Log />{/if}
<!-- Hyphen doesn't store what another system answers. -->
{#if studio.shown.start.from.kind !== "connection"}
  <section class="grid gap-3 border-t border-hairline pt-5">
    <h3 class="text-sm! font-medium!">{$_t("Past messages")}</h3>
    {#each now?.past ?? [] as { id, startedAt, total, open, stopped } (id)}
      <div class="grid gap-2 rounded-lg border border-hairline px-3 py-2.5 text-[13px]/5">
        <p>
          <span class="font-medium">{messageWords(total)}</span>
          <span class="text-muted">· {ago(startedAt, $clock, $locale ?? undefined)}</span>
        </p>
        {#if open}
          <div class="flex items-center justify-between gap-3">
            <p class="text-muted" role="status">
              {$_t("{count} still to go", { values: { count: open.toLocaleString($locale ?? undefined) } })}
            </p>
            <Button kind="text" busy={stopping} onclick={() => stop(id)}>{$_t("Stop")}</Button>
          </div>
        {:else}
          <p class="text-muted">
            {stopped
              ? $_t("Stopped. {count, plural, one {# message was not sent.} other {# messages were not sent.}}", {
                  values: { count: stopped },
                })
              : $_t("All went through the flow.")}
          </p>
        {/if}
      </div>
    {/each}
    <p class="text-[13px]/5 text-muted">
      {$_t("Send stored messages through the flow, such as after an outage or for a new destination.")}
    </p>
    <div>
      <Button disabled={!studio.flow.enabled} onclick={() => (choosing = true)}
        >{$_t("Send past messages")}</Button
      >
    </div>
  </section>
{/if}
{#if choosing}<PastDialog onclose={() => (choosing = false)} />{/if}
