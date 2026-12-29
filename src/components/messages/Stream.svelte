<script lang="ts">
  import { Button, Panel, EmptyState } from "$components/ui";
  import { Columns } from "$layouts";
  import { _t, preferences, type IDevice, type ISite } from "$lib";
  import { shortTopic } from "$lib/messages";
  import type { StreamMessage } from "$lib/stream";
  import { matching } from "$lib/stream";
  import { offsetIn, timeIn, zoneFor } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  import MessageView from "./MessageView.svelte";
  /** What the whole fleet sends, newest first, and one message in full. */
  let {
    messages,
    devices,
    sites,
  }: {
    messages: StreamMessage[];
    /** By identity. */
    devices: Map<string, IDevice>;
    /** By id. */
    sites: Map<string, ISite>;
  } = $props();

  const MOST_SHOWN = 100;
  let words = $state("");
  let shownRows = $state(MOST_SHOWN);
  let picked = $state<string>();
  // Devices are in many places here, so one time zone fits none of them.
  const zone = $derived(zoneFor(undefined, $preferences.times));

  const deviceOf = ({ identity }: StreamMessage) => devices.get(identity ?? "");
  const siteOf = (message: StreamMessage) =>
    sites.get(String(deviceOf(message)?.site ?? ""));
  const found = $derived(
    matching(messages, words, (message) => [
      deviceOf(message)?.name,
      siteOf(message)?.name,
    ]),
  );
  const shown = $derived(
    messages.find(({ id }) => id === picked) ?? found[0],
  );
  const short = (at: number) =>
    Date.now() - at < 12 * 3_600_000
      ? timeIn(zone, at, $locale ?? undefined, true)
      : new Intl.DateTimeFormat($locale ?? undefined, {
          timeZone: zone,
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }).format(at);

  let detail = $state<HTMLElement>();
  const pick = (id: string) => {
    picked = id;
    // On a phone the message itself is below the list.
    if (matchMedia("(max-width: 899.98px)").matches)
      detail?.scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
  };
</script>

<Columns follow>
  {#snippet main()}
    <Panel flush>
      <div class="border-b border-hairline p-3.5">
        <input
          type="search"
          class="control"
          placeholder={$_t("Search by device, site, topic or value")}
          aria-label={$_t("Search by device, site, topic or value")}
          bind:value={words}
        />
      </div>
      {#if found.length}
        <table class="data-table">
          <caption class="sr-only">{$_t("Messages from your devices")}</caption>
          <thead>
            <tr>
              <th scope="col"
                >{$_t("Time, {zone}", {
                  values: { zone: offsetIn(zone, Date.now()) },
                })}</th
              >
              <th scope="col">{$_t("Device")}</th>
              <th scope="col">{$_t("Site")}</th>
              <th scope="col">{$_t("Topic")}</th>
              <th scope="col">{$_t("Data")}</th>
            </tr>
          </thead>
          <tbody>
            {#each found.slice(0, shownRows) as message (message.id)}
              {@const device = deviceOf(message)}
              <tr class={message === shown ? "bg-surface" : ""}>
                <td data-label={$_t("Time")}>
                  <button
                    type="button"
                    class="link min-h-6 font-mono text-[13px] whitespace-nowrap"
                    aria-pressed={message === shown}
                    onclick={() => pick(message.id)}>{short(message.at)}</button
                  >
                </td>
                <td data-label={$_t("Device")}>
                  {#if device}
                    <a class="link" href="/devices/{device.id}">{device.name}</a>
                  {:else}
                    <span class="text-muted">{$_t("Not a device you have")}</span>
                  {/if}
                </td>
                <td data-label={$_t("Site")}
                  >{siteOf(message)?.name ?? $_t("No site")}</td
                >
                <td data-label={$_t("Topic")}
                  ><code class="text-[13px]"
                    >{#each shortTopic(message.topic, message.identity ?? "").split("/") as part, i (i)}{i
                        ? "/"
                        : ""}<wbr />{part}{/each}</code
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
        {#if found.length > shownRows}
          <div class="p-3.5">
            <Button onclick={() => (shownRows += MOST_SHOWN)}
              >{$_t("Show older")}</Button
            >
          </div>
        {/if}
      {:else if words.trim()}
        <EmptyState
          title={$_t("Nothing matches “{words}”", { values: { words: words.trim() } })}
          text={$_t("New messages show here as soon as one does.")}
        />
      {:else}
        <EmptyState
          title={$_t("Listening")}
          text={$_t("No device has sent anything yet. Messages show here the moment they arrive.")}
        />
      {/if}
    </Panel>
  {/snippet}
  {#snippet side()}
    <div class="scroll-mt-20" bind:this={detail}>
      {#if shown}
        <Panel title={deviceOf(shown)?.name ?? $_t("Message")}>
          <MessageView
            topic={shown.topic}
            text={shown.text}
            at={shown.at}
            {zone}
            class="max-h-[60vh]"
          />
        </Panel>
      {/if}
    </div>
  {/snippet}
</Columns>
