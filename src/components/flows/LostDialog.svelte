<script lang="ts">
  import Loaded from "$components/fleet/Loaded.svelte";
  import { Button, Dialog } from "$components/ui";
  import { _t, FlowDeliveryModel, FlowRunModel, preferences, type FlowLost } from "$lib";
  import { problemWords } from "$lib/flows/words";
  import { zoneFor } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  import Json from "./Json.svelte";
  /** One message that didn't get through, as the step got it. */
  let {
    one,
    busy,
    onagain,
    ondrop,
    onclose,
  }: {
    one: FlowLost;
    busy: boolean;
    onagain: () => void;
    ondrop: () => void;
    onclose: () => void;
  } = $props();
  let open = $state(true);
  const zone = $derived(zoneFor(undefined, $preferences.times));
  const moment = (at: string) =>
    new Intl.DateTimeFormat($locale ?? undefined, {
      timeZone: zone,
      dateStyle: "medium",
      timeStyle: "medium",
    }).format(new Date(at));
  const load = async (): Promise<{ message?: unknown }> => {
    const query = { id: one.id } as any;
    if (one.kind === "delivery") {
      const found = await new FlowDeliveryModel().find(query).fetchOne();
      return found ? { message: found.content.message } : {};
    }
    const found = await new FlowRunModel().find(query).fetchOne();
    const stuck = found?.content.stuck?.find(({ step }) => step === one.problem.step);
    return found ? { message: stuck ? stuck.message : found.content.message } : {};
  };
</script>

<Dialog bind:open side title={$_t("Not delivered")} {onclose}>
  <div class="grid gap-5">
    <p class="rounded-lg border border-offline px-3 py-2.5 text-sm/[22px] [overflow-wrap:anywhere]">
      {problemWords(one.problem)}
    </p>
    <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 text-sm">
      <dt class="text-muted">{$_t("Flow")}</dt>
      <dd>
        <a
          class="underline decoration-border-strong underline-offset-4 hover:decoration-ink"
          href="/admin/forwarders/flows/{one.flow.id}?view=live">{one.flow.name}</a
        >
      </dd>
      {#if one.device}
        <dt class="text-muted">{$_t("Device")}</dt>
        <dd class="[overflow-wrap:anywhere]">{one.device.name || one.device.identity}</dd>
      {/if}
      {#if one.topic}
        <dt class="text-muted">{$_t("Topic")}</dt>
        <dd><code class="text-[13px]/5 break-all">{one.topic}</code></dd>
      {/if}
      {#if one.receivedAt}
        <dt class="text-muted">{$_t("Came in")}</dt>
        <dd>{moment(one.receivedAt)}</dd>
      {/if}
      <dt class="text-muted">{$_t("Given up")}</dt>
      <dd>
        {moment(one.at)}{#if one.kind === "delivery"}, {$_t(
            "after {count, plural, one {# try} other {# tries}}",
            { values: { count: one.tries } },
          )}{/if}
      </dd>
    </dl>
    <Loaded {load} live={false}>
      {#snippet children(found)}
        {#if found.message !== undefined}
          <Json title={$_t("The message as this step got it")} value={found.message} />
        {:else}
          <p class="text-sm text-muted">{$_t("This message is not on the list any more.")}</p>
        {/if}
      {/snippet}
    </Loaded>
    <p class="text-[13px]/5 text-muted">
      {$_t(
        "Sending it again goes on where it stopped. If you changed the flow before that step, the message goes through the changed flow instead, and only to where it didn't arrive.",
      )}
    </p>
    {#if !one.flow.enabled}
      <p class="text-[13px]/5 text-warn">
        {$_t("The flow is off. A message that is sent again waits until it is on.")}
      </p>
    {/if}
  </div>
  {#snippet footer()}
    <Button class="mr-auto" disabled={busy} onclick={ondrop}>{$_t("Take off the list")}</Button>
    <Button kind="main" {busy} onclick={onagain}>{$_t("Send again")}</Button>
  {/snippet}
</Dialog>
