<script lang="ts">
  import Loaded from "$components/fleet/Loaded.svelte";
  import Stream from "$components/messages/Stream.svelte";
  import { Button } from "$components/ui";
  import { Page } from "$layouts";
  import {
    _t,
    DeviceModel,
    LocalSocket,
    SiteModel,
    siteUser,
    type FireHoseEvent,
    type IDevice,
    type ISite,
    type SocketMessage,
  } from "$lib";
  import { tabsFor } from "$lib/navigation";
  import { joined, startOf, type StreamMessage } from "$lib/stream";
  import { onMount } from "svelte";
  /** Everything the fleet sends, as it arrives. */
  let messages = $state.raw<StreamMessage[]>([]);
  /** What came while somebody was reading. */
  let held = $state.raw<StreamMessage[]>([]);
  let paused = $state(false);
  let devices = $state.raw(new Map<string, IDevice>());
  let sites = $state.raw(new Map<string, ISite>());

  const load = async () => {
    const [latest, found] = await Promise.all([
      new DeviceModel().latest(),
      new SiteModel().all(),
    ]);
    devices = new Map(latest.map(({ device }) => [device.identity, device]));
    sites = new Map(found.map((site) => [String(site.id), site]));
    if (!messages.length) messages = joined(startOf(latest), []);
    return true;
  };

  const heard = (event: SocketMessage<FireHoseEvent>) => {
    const message: StreamMessage = {
      id: String(event._uid),
      topic: event.topic,
      text: String(event.message),
      at: Date.now(),
      identity: event.device?.identity,
    };
    if (paused) held = joined([message], held);
    else messages = joined([message], messages);
  };
  const pause = () => {
    if (paused) {
      messages = joined(held, messages);
      held = [];
    }
    paused = !paused;
  };
  onMount(() => {
    LocalSocket.instance.listen("firehose", heard);
    return () => LocalSocket.instance.forget("firehose", heard);
  });

  const tabs = $derived(
    tabsFor("/admin/events", $siteUser?.role).map(({ href, label }) => ({
      href,
      label: $_t(label),
    })),
  );
</script>

<Page title={$_t("Events")} {tabs}>
  {#snippet lead()}{$_t("Everything the fleet sends, as it arrives.")}{/snippet}
  {#snippet actions()}
    {#if paused}
      <span class="text-[13px]/5 text-muted" role="status">
        {$_t("Paused. {count} new.", { values: { count: held.length } })}
      </span>
    {/if}
    <Button onclick={pause}
      >{paused ? $_t("Continue") : $_t("Pause")}</Button
    >
  {/snippet}
  <Loaded {load}>
    <Stream {messages} {devices} {sites} />
  </Loaded>
</Page>
