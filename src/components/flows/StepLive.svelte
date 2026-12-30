<script lang="ts">
  import { Button } from "$components/ui";
  import { _t } from "$lib";
  import { START, stepOf } from "$lib/flows/drawing";
  import { cameTo, messageWords, writes } from "$lib/flows/states";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { problemWords } from "$lib/flows/words";
  import { answersOn, serviceOf } from "$lib/flows/services";
  import Answers from "./Answers.svelte";
  import Log from "./Log.svelte";
  import Period from "./Period.svelte";
  /** What one step did in the last hours, and what is stuck there. */
  let { id }: { id: string } = $props();
  const studio = useStudio();
  const now = $derived(studio.live.now);
  const step = $derived(stepOf(studio.shown, id));
  const here = $derived(now?.steps[id]);
  const came = $derived(id === START ? now?.came : cameTo(studio.shown, now?.wires, id));
  const answers = $derived.by(() => {
    if (step?.kind !== "send") return false;
    const { connections, services } = studio.around;
    const connection = connections.find((one) => one.id === step.settings.connection);
    return answersOn(
      serviceOf(services, connection)?.actions.find(({ name }) => name === step.settings.action),
    );
  });
</script>

<Period />
{#if now}
  <dl class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-sm">
    <dt class="text-muted">{$_t("Came here")}</dt>
    <dd class="tabular-nums">{messageWords(came ?? 0)}</dd>
    {#if step?.kind === "send"}
      <dt class="text-muted">{$_t("Sent")}</dt>
      <dd class="tabular-nums">{messageWords(here?.sent ?? 0)}</dd>
    {/if}
    {#if here?.held}
      <dt class="text-muted">{$_t("Waits here now")}</dt>
      <dd class="tabular-nums">{messageWords(here.held)}</dd>
    {/if}
    {#if here?.trying}
      <dt class="text-warn">{$_t("Tried again soon")}</dt>
      <dd class="tabular-nums">{messageWords(here.trying)}</dd>
    {/if}
    {#if here?.failed}
      <dt class="text-offline">
        {step?.kind === "send" ? $_t("Not delivered") : $_t("Stopped here")}
      </dt>
      <dd class="tabular-nums">{messageWords(here.failed)}</dd>
    {/if}
  </dl>
  {#if here?.problem}
    <div class="grid gap-1 rounded-lg border border-warn px-3 py-2.5 text-[13px]/5">
      <p class="text-muted">{$_t("The last reason")}</p>
      <p class="[overflow-wrap:anywhere] text-warn">{problemWords(here.problem)}</p>
    </div>
  {/if}
  {#if here?.failed}
    <div>
      <Button href="/admin/forwarders/lost?flow={studio.flow.id}&step={id}"
        >{$_t("See these messages")}</Button
      >
    </div>
  {/if}
{/if}
{#if step && writes(step)}
  {#key id}<Log {id} />{/key}
{/if}
{#if answers}
  {#key id}<Answers {id} />{/key}
{/if}
