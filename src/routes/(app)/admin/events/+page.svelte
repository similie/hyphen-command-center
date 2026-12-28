<script lang="ts">
  import { EventsRawViewer } from "$components";
  import { Page } from "$layouts";
  import {
    type FireHoseEvent,
    type SocketMessage,
    LocalSocket,
    siteUser,
    _t,
  } from "$lib";
  import { tabsFor } from "$lib/navigation";
  import { onDestroy, onMount } from "svelte";
  let events = $state<SocketMessage<FireHoseEvent>[]>([] as SocketMessage[]);
  const firehose = (event: SocketMessage<FireHoseEvent>) => {
    const saved = [...events];
    saved.unshift(event);
    events = saved;
  };

  const tabs = $derived(
    tabsFor("/admin/events", $siteUser?.role).map(({ href, label }) => ({
      href,
      label: $_t(label),
    })),
  );

  onMount(() => {
    LocalSocket.instance.listen("firehose", firehose);
  });

  onDestroy(() => {
    LocalSocket.instance.forget("firehose", firehose);
  });
</script>

<Page title={$_t("Events")} {tabs}>
  {#snippet lead()}{$_t("Raw messages from your devices, as they arrive.")}{/snippet}
  <EventsRawViewer {events} />
</Page>
