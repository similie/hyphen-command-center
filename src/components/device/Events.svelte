<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button, Panel } from "$components/ui";
  import {
    _t,
    copyToClipboard,
    decodeBufferJson,
    DeviceStream,
    LocalSocket,
    siteUser,
    t,
    UserRoles,
    type FireHoseEvent,
    type SocketMessage,
  } from "$lib";
  import { shortTopic } from "$lib/messages";
  import { openDevice } from "$lib/open-device.svelte";
  import { offsetIn, timeIn } from "$lib/time-zones";
  import { onMount } from "svelte";
  import { locale } from "svelte-i18n";
  /** What this device sends, as it arrives, and the newest of what is stored. */
  const open = openDevice();

  type Message = { id: string; topic: string; text: string; at: number };
  const PAGE = 50;
  const MOST = 1000;
  let received = $state.raw<Message[]>([]);
  /** Commands can hold passwords. The API keeps them from visitors as well. */
  const isCommand = ({ topic }: Message) =>
    /\/Post\/(Function|Variable)\//.test(topic);
  const messages = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.MANAGER
      ? received
      : received.filter((message) => !isCommand(message)),
  );
  let picked = $state<string>();
  let loading = $state(true);
  let failed = $state(false);
  let more = $state(false);
  const shown = $derived(
    messages.find(({ id }) => id === picked) ?? messages[0],
  );

  const read = async () => {
    loading = true;
    failed = false;
    const last = received.at(-1);
    try {
      const rows = await new DeviceStream()
        .find({
          device: open.device.identity,
          ...(last && {
            createdAt: { "<=": new Date(last.at).toISOString() },
          }),
        } as any)
        .sort({ createdAt: "DESC" })
        .limit(PAGE)
        .fetch();
      const known = new Set(received.map(({ id }) => id));
      const older = rows
        .filter(({ id }) => !known.has(String(id)))
        .map((row) => ({
          id: String(row.id),
          topic: row.topic,
          text: decodeBufferJson(row.payload as any),
          at: +new Date(row.createdAt as unknown as string),
        }));
      received = [...received, ...older];
      more = rows.length === PAGE && older.length > 0;
    } catch (error) {
      console.error("Error reading the messages:", error);
      failed = true;
    }
    loading = false;
  };
  const heard = (event: SocketMessage<FireHoseEvent>) => {
    const message: Message = {
      id: String(event._uid),
      topic: event.topic,
      text: String(event.message),
      at: Date.now(),
    };
    received = [message, ...received].slice(0, MOST);
  };
  onMount(() => {
    read();
    const topic = `device/${open.device.identity}`;
    LocalSocket.instance.listen(topic, heard);
    return () => LocalSocket.instance.forget(topic, heard);
  });

  const full = $derived.by(() => {
    try {
      return JSON.stringify(JSON.parse(shown?.text ?? ""), null, 2);
    } catch {
      return shown?.text ?? "";
    }
  });
  const moment = (at: number) =>
    new Intl.DateTimeFormat($locale ?? undefined, {
      timeZone: open.shownZone,
      dateStyle: "medium",
      timeStyle: "medium",
    }).format(at);
  /** The day too, once it isn't today. */
  const short = (at: number) =>
    Date.now() - at < 12 * 3_600_000
      ? timeIn(open.shownZone, at, $locale ?? undefined, true)
      : new Intl.DateTimeFormat($locale ?? undefined, {
          timeZone: open.shownZone,
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }).format(at);
</script>

<Panel title={$_t("Events")} flush>
  {#snippet aside()}
    <span class="inline-flex items-center gap-2 text-[13px]/5 text-muted">
      <span aria-hidden="true" class="size-2 rounded-full bg-on"></span>
      {$_t("Live")}
    </span>
  {/snippet}
  {#if messages.length}
    <div class="max-h-[420px] overflow-y-auto" data-scroll>
      <table class="data-table">
        <caption class="sr-only">{$_t("Messages from this device")}</caption>
        <thead class="sticky top-0 bg-raised">
          <tr>
            <th scope="col"
              >{$_t("Time, {zone}", {
                values: { zone: offsetIn(open.shownZone, Date.now()) },
              })}</th
            >
            <th scope="col">{$_t("Topic")}</th>
            <th scope="col">{$_t("Data")}</th>
          </tr>
        </thead>
        <tbody>
          {#each messages as message (message.id)}
            <tr class={message === shown ? "bg-surface" : ""}>
              <td data-label={$_t("Time")}>
                <button
                  type="button"
                  class="link min-h-6 font-mono text-[13px] whitespace-nowrap"
                  aria-pressed={message === shown}
                  onclick={() => (picked = message.id)}
                  >{short(message.at)}</button
                >
              </td>
              <td data-label={$_t("Topic")}
                ><code class="text-[13px] break-all"
                  >{shortTopic(message.topic, open.device.identity)}</code
                ></td
              >
              <td data-label={$_t("Data")}
                ><code class="line-clamp-1 text-[13px] break-all text-muted"
                  >{message.text.slice(0, 120)}</code
                ></td
              >
            </tr>
          {/each}
        </tbody>
      </table>
      {#if more}
        <div class="p-3.5">
          <Button busy={loading} onclick={read}>{$_t("Show older")}</Button>
        </div>
      {/if}
    </div>
    {#if shown}
      <div class="border-t border-hairline p-3.5">
        <div class="flex items-start justify-between gap-3">
          <p class="min-w-0 text-[13px]/5 text-muted">
            <code class="block break-all text-ink">{shown.topic}</code>
            {moment(shown.at)}
          </p>
          <Button
            kind="text"
            onclick={() =>
              copyToClipboard(shown.text, () => Toast.success(t("Copied"), 3000))}
            >{$_t("Copy")}</Button
          >
        </div>
        <pre
          class="mt-3 max-h-[360px] overflow-auto text-[13px]/5 break-words whitespace-pre-wrap"
          data-scroll>{full}</pre>
      </div>
    {/if}
  {:else if loading}
    <p class="px-3.5 py-4 text-muted" role="status">{$_t("Loading")}</p>
  {:else if !failed}
    <p class="px-3.5 py-4 text-muted">
      {$_t("Nothing yet. Messages show here the moment they arrive.")}
    </p>
  {/if}
  {#if failed}
    <div
      class="flex flex-wrap items-center gap-x-4 gap-y-2 px-3.5 py-4 text-muted"
    >
      {$_t("The messages did not load.")}
      <Button onclick={read}>{$_t("Try again")}</Button>
    </div>
  {/if}
</Panel>
