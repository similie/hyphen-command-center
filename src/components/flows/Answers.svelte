<script lang="ts">
  import { _t, clock, FlowModel, type FlowAnswer } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { answerWords, readAnswer, tookWords } from "$lib/flows/words";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  import Json from "./Json.svelte";
  import Request from "./Request.svelte";
  /** What another system said to the last messages of a step. */
  let { id }: { id: string } = $props();
  const studio = useStudio();
  const api = new FlowModel();
  let answers = $state.raw<FlowAnswer[]>();
  let failed = $state(false);
  let asked = 0;
  const look = async () => {
    const mine = ++asked;
    try {
      const found = await api.answers(studio.flow.id as string, id);
      if (mine !== asked) return;
      answers = found;
      failed = false;
    } catch (error) {
      if (mine !== asked) return;
      console.error("Error reading the last answers:", error);
      failed = true;
    }
  };
  // Together with the numbers above.
  $effect(() => {
    void studio.live.now;
    void look();
  });
</script>

<section class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 border-t border-hairline pt-5">
  <div>
    <h3 class="text-sm! font-medium!">{$_t("What it answered")}</h3>
    <p class="text-[13px]/5 text-muted">
      {$_t("The last 20 answers. They are gone after a day.")}
    </p>
  </div>
  {#if failed}
    <p class="text-[13px]/5 text-warn" role="alert">
      {$_t("The answers did not load. The flow itself is not affected.")}
    </p>
  {/if}
  {#if answers?.length}
    <ul class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5">
      {#each answers as one (one.id)}
        <li>
          <details class="group min-w-0 rounded-lg border border-hairline open:border-border-strong">
            <summary class="cursor-pointer px-3 py-2 text-[13px]/5">
              <span class="font-medium [overflow-wrap:anywhere]"
                >{one.device?.name || one.device?.identity || $_t("Several messages together")}</span
              >
              <span class="block text-muted">
                <span class={one.arrived ? "text-brand-text" : "text-offline"}
                  >{one.status ?? (one.arrived ? $_t("Arrived") : $_t("No answer"))}</span
                >
                · {tookWords(one.took, $locale ?? undefined)} · {ago(one.at, $clock, $locale ?? undefined)}
              </span>
              <span class="block truncate text-muted group-open:hidden">{answerWords(one)}</span>
            </summary>
            <div class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 border-t border-hairline px-3 py-3">
              {#if one.reason}
                <p class="text-[13px]/5 [overflow-wrap:anywhere] text-warn">{one.reason}</p>
              {/if}
              {#if one.text}
                <Json title={$_t("The answer")} value={readAnswer(one)} />
                {#if one.cut}
                  <p class="text-[13px]/5 text-muted">
                    {$_t("It is longer than this. Only the start is kept.")}
                  </p>
                {/if}
              {/if}
              {#if one.sent}
                <div class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
                  <h4 class="text-[13px]/5 font-medium">{$_t("This was sent")}</h4>
                  <Request request={one.sent} />
                </div>
              {/if}
            </div>
          </details>
        </li>
      {/each}
    </ul>
  {:else if answers}
    <p class="text-[13px]/5 text-muted">
      {$_t("There are none now. They appear here with the next message.")}
    </p>
  {/if}
</section>
