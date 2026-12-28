<script lang="ts">
  import { Panel } from "$components/ui";
  import { _t, clock, LocalSocket, type IForwarders } from "$lib";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** What the other system answered, while this page is open. */
  let { forwarders }: { forwarders: IForwarders[] } = $props();
  type Reply = { name: string; at: number; text: string };
  let last = $state.raw<Reply>();
  const ids = $derived(forwarders.map(({ id }) => id).join());
  $effect(() => {
    ids;
    const listening = forwarders.map(({ id, name }) => {
      const topic = `forwarder/${id}/artifacts`;
      const heard = ({ _uid, _date, ...reply }: any) =>
        (last = { name, at: Date.now(), text: JSON.stringify(reply, null, 2) });
      LocalSocket.instance.listen(topic, heard);
      return () => LocalSocket.instance.forget(topic, heard);
    });
    return () => listening.forEach((stop) => stop());
  });
</script>

<Panel title={$_t("Last reply")}>
  {#snippet aside()}
    {#if last}
      <span class="text-[13px]/5 text-muted"
        >{last.name}, {ago(last.at, $clock, $locale ?? undefined)}</span
      >
    {/if}
  {/snippet}
  {#if last}
    <pre
      class="max-h-[360px] overflow-auto text-[13px]/5 break-words whitespace-pre-wrap"
      data-scroll>{last.text}</pre>
  {:else}
    <p class="text-muted">
      {$_t(
        "What the other system answers shows here, when a message is sent on while this page is open.",
      )}
    </p>
  {/if}
</Panel>
