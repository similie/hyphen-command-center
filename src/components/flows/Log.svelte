<script lang="ts">
  import { Button } from "$components/ui";
  import { _t, FlowModel, preferences, type FlowLogLine } from "$lib";
  import { stepOf } from "$lib/flows/drawing";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { logWords, nameOf, readAnswer } from "$lib/flows/words";
  import { timeIn, zoneFor } from "$lib/time-zones";
  import { onMount } from "svelte";
  import { locale } from "svelte-i18n";
  import Json from "./Json.svelte";
  /** What the steps of a flow wrote down, or one of them. It follows by itself. */
  let { id }: { id?: string } = $props();
  const EVERY = 3000;
  const MOST = 50;
  const studio = useStudio();
  const api = new FlowModel();
  let lines = $state.raw<FlowLogLine[]>();
  let failed = $state(false);
  let paused = $state(false);
  let asked = 0;
  let busy = false;
  const look = async () => {
    if (busy) return;
    const mine = ++asked;
    busy = true;
    try {
      const found = await api.log(studio.flow.id as string, id);
      if (mine === asked && !paused) lines = found.slice(0, MOST);
      failed = false;
    } catch (error) {
      console.error("Error reading the log of a flow:", error);
      failed = mine === asked;
    }
    busy = false;
  };
  onMount(() => {
    void look();
    const timer = setInterval(() => {
      if (!paused && document.visibilityState === "visible") void look();
    }, EVERY);
    return () => {
      clearInterval(timer);
      asked++;
    };
  });
  const pause = () => {
    paused = !paused;
    if (!paused) void look();
  };
  const zone = $derived(zoneFor(undefined, $preferences.times));
</script>

<section class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 border-t border-hairline pt-5">
  <div>
    <div class="flex items-center justify-between gap-3">
      <h3 class="text-sm! font-medium!">{$_t("Log")}</h3>
      {#if lines?.length}
        <Button kind="text" onclick={pause}
          >{paused ? $_t("Follow again") : $_t("Pause")}</Button
        >
      {/if}
    </div>
    <p class="text-[13px]/5 text-muted">
      {paused
        ? $_t("Paused, so you can read it. The flow itself goes on.")
        : $_t("The newest first. It is gone after a day.")}
    </p>
  </div>
  {#if failed}
    <p class="text-[13px]/5 text-warn" role="alert">
      {$_t("The log did not load. The flow itself is not affected.")}
    </p>
  {/if}
  {#if lines?.length}
    <ul class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5">
      {#each lines as line (line.id)}
        <li>
          <details class="group min-w-0 rounded-lg border border-hairline open:border-border-strong">
            <summary class="cursor-pointer px-3 py-2 text-[13px]/5">
              <span class="text-muted">
                <span class="tabular-nums"
                  >{timeIn(zone, +new Date(line.at), $locale ?? undefined, true)}</span
                >
                · {line.device?.name || line.device?.identity || $_t("Several messages together")}
              </span>
              {#if !id && stepOf(studio.shown, line.step)}
                <span class="block font-medium [overflow-wrap:anywhere]"
                  >{nameOf(studio.shown, line.step)}</span
                >
              {/if}
              <span class="block truncate font-mono group-open:hidden">{logWords(line)}</span>
            </summary>
            <div class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 border-t border-hairline px-3 py-3">
              {#if line.text}
                <Json title={line.topic ?? $_t("In the log")} value={readAnswer(line)} />
              {:else}
                <p class="text-[13px]/5">{logWords(line)}</p>
              {/if}
              {#if line.found}
                <Json title={$_t("Found on the way")} value={readAnswer({ text: line.found })} />
              {/if}
              {#if line.cut}
                <p class="text-[13px]/5 text-muted">
                  {$_t("It is longer than this. Only the start is kept.")}
                </p>
              {/if}
            </div>
          </details>
        </li>
      {/each}
    </ul>
  {:else if lines}
    <p class="text-[13px]/5 text-muted">
      {$_t("Nothing yet. It appears here with the next message.")}
    </p>
  {/if}
</section>
