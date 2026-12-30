<script lang="ts">
  import { Button, Field } from "$components/ui";
  import { _t, clock } from "$lib";
  import { START, stepOf } from "$lib/flows/drawing";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { outWords, problemWords, timeWords } from "$lib/flows/words";
  import { ago } from "$lib/time-zones";
  import type { Snippet } from "svelte";
  import { locale } from "svelte-i18n";
  import Json from "./Json.svelte";
  import Request from "./Request.svelte";
  /** What one step made of the message that somebody tries. */
  let { id }: { id: string } = $props();

  const studio = useStudio();
  const trial = $derived(studio.trial);
  const step = $derived(stepOf(studio.shown, id));
  const here = $derived(trial.result?.steps[id]);
  const visits = $derived(here?.visits ?? []);
  let at = $state(0);
  const visit = $derived(visits[Math.min(at, visits.length - 1)]);
  const went = $derived(visit?.went ?? []);
  /** What was found on the way, such as an answer. */
  const found = $derived(went[0]?.found ?? visit?.came?.found ?? {});
  const same = $derived(
    went.length === 1 &&
      JSON.stringify(went[0].message) === JSON.stringify(visit?.came?.message),
  );

  /** As one answer: several messages were the items of a list. */
  const answerNow = () =>
    trial.answers[id] ?? (went.length === 1 ? went[0].message : went.map(({ message }) => message));

  const answered = $derived(id in trial.answers);
  let text = $state("");
  let odd = $state(false);
  /** Somebody writes another answer than the last real one. */
  let writing = $state(false);
  const pretend = (event: SubmitEvent) => {
    event.preventDefault();
    odd = false;
    try {
      void trial.answer(id, JSON.parse(text));
      writing = false;
    } catch {
      odd = true;
    }
  };
</script>

{#snippet write(more?: Snippet)}
  <form class="grid gap-3" onsubmit={pretend}>
    <Field
      label={$_t("An answer to go on with, as JSON")}
      error={odd ? $_t("This isn't JSON yet") : ""}
    >
      {#snippet children(attributes)}
        <textarea
          {...attributes}
          class="control font-mono text-[13px]!"
          rows={writing ? 10 : 4}
          autocapitalize="off"
          spellcheck="false"
          placeholder={'{ "level": 2 }'}
          bind:value={text}
        ></textarea>
      {/snippet}
    </Field>
    <div class="flex flex-wrap gap-2.5">
      <Button type="submit">{$_t("Go on with this")}</Button>
      {@render more?.()}
    </div>
  </form>
{/snippet}
{#snippet askNow()}
  <Button busy={trial.busy} onclick={() => trial.run(id)}>{$_t("Ask it now")}</Button>
{/snippet}
{#snippet leave()}
  <Button onclick={() => (writing = false)}>{$_t("Cancel")}</Button>
{/snippet}

{#if id === START}
  {#if trial.message}
    <Json title={$_t("The message")} value={trial.message.content} />
  {/if}
{:else if !visit}
  <p class="text-sm/[22px] text-muted">
    {trial.result
      ? $_t("This message didn't come here.")
      : $_t("Choose a message to try the flow with.")}
  </p>
{:else}
  {#if here && here.count > 1}
    <div class="flex items-center justify-between gap-3">
      <p class="text-[13px]/5 text-muted" role="status">
        {$_t("Message {number} of {count}", {
          values: { number: Math.min(at, visits.length - 1) + 1, count: here.count },
        })}
        {#if here.count > visits.length}{$_t("Only the first {count} are shown.", {
            values: { count: visits.length },
          })}{/if}
      </p>
      <div class="flex gap-3.5">
        <Button kind="text" disabled={at <= 0} onclick={() => at--}
          >{$_t("Previous")}</Button
        >
        <Button kind="text" disabled={at >= visits.length - 1} onclick={() => at++}
          >{$_t("Next")}</Button
        >
      </div>
    </div>
  {/if}
  {#if visit.problems.length}
    <ul class="grid gap-1 rounded-lg border border-warn px-3 py-2.5 text-[13px]/5 text-warn">
      {#each visit.problems as problem, i (i)}<li>{problemWords(problem)}</li>{/each}
    </ul>
  {/if}
  {#if !visit.came}
    <p class="text-sm/[22px] text-muted">{$_t("This is too much to show here.")}</p>
  {/if}

  {#if visit.logged?.length}
    {#if step?.kind === "log"}
      <Json title={$_t("This would be in the log")} value={visit.logged[0]} />
    {:else}
      <Json title={$_t("The code writes this to the log")} value={visit.logged.join("\n")} />
    {/if}
  {/if}

  {#if visit.asks && !went.length}
    <p class="text-sm/[22px]">
      {$_t("Nothing was asked. Give an answer to go on with, or ask the other system now.")}
    </p>
    {@render write(askNow)}
    <h3 class="text-sm! font-medium!">{$_t("This would be asked")}</h3>
    <Request request={visit.asks} />
  {:else if visit.asks && answered}
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-[13px]/5 text-muted">
        {$_t("The trial keeps this answer, and doesn't ask again.")}
      </p>
      <Button kind="text" onclick={() => trial.answer(id)}>{$_t("Another answer")}</Button>
    </div>
  {/if}

  {#if visit.sends}
    <h3 class="text-sm! font-medium!">{$_t("This would be sent")}</h3>
    <Request request={visit.sends} />
  {/if}
  {#if visit.answer}
    {@const { from, at: when } = visit.answer}
    <section class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 border-t border-hairline pt-5">
      <h3 class="text-sm! font-medium!">{$_t("What it answers")}</h3>
      <p class="text-[13px]/5 text-muted">
        {#if from === "nobody"}
          {$_t("There is no real answer from the last day. Write one to see what the next steps make of it.")}
        {:else if from === "you"}
          {$_t("The trial goes on with the answer you wrote.")}
        {:else}
          {$_t("The trial goes on with the last real answer ({when}).", {
            values: { when: ago(when!, $clock, $locale ?? undefined) },
          })}
        {/if}
      </p>
      {#if from === "nobody"}
        {@render write()}
      {:else if writing}
        {@render write(leave)}
      {:else}
        <div class="flex flex-wrap gap-2.5">
          <Button onclick={() => ((text = JSON.stringify(answerNow(), null, 2)), (writing = true))}
            >{$_t("Change the answer")}</Button
          >
          {#if from === "you"}
            <Button onclick={() => trial.answer(id)}>{$_t("Take it away")}</Button>
          {/if}
        </div>
      {/if}
    </section>
  {/if}
  {#if visit.waits}
    {@const values = { time: timeWords(visit.waits.seconds) }}
    <p class="text-sm/[22px]">
      {visit.waits.kind === "collect"
        ? $_t("It would collect messages here for up to {time}. The trial goes on with this one.", { values })
        : visit.waits.kind === "pace"
          ? $_t("One message goes on in {time}. The trial goes on at once.", { values })
          : $_t("It would wait here for {time}. The trial goes on at once.", { values })}
    </p>
  {/if}
  {#if step?.kind === "log"}
    <p class="text-[13px]/5 text-muted">{$_t("The message itself goes on as it is.")}</p>
  {:else if went.length && !writing}
    {@const way = outWords(step, went[0].out ?? "")}
    {#if way && step?.kind !== "ask" && step?.kind !== "send"}
      <p class="text-sm">
        {$_t("It goes on along \"{way}\".", {
          values: { way: went.map(({ out }) => outWords(step, out ?? "")).join(", ") },
        })}
      </p>
    {/if}
    {#if same}
      <Json title={$_t("The message goes on unchanged")} value={went[0].message} />
    {:else}
      <Json
        title={went.length > 1
          ? $_t("The first of {count} messages that go on", { values: { count: went.length } })
          : visit.answer
            ? $_t("The answer goes on like this")
            : $_t("The message goes on like this")}
        value={went[0].message}
        before={visit.answer ? undefined : visit.came && { value: visit.came.message }}
      />
    {/if}
  {:else if visit.answer && visit.answer.from !== "nobody" && !went.length}
    <p class="text-sm/[22px]">{$_t("The answer is an empty list, so nothing goes on.")}</p>
  {:else if !visit.sends && !visit.waits && !visit.asks && visit.came && !visit.problems.some(({ warning }) => !warning)}
    <p class="text-sm/[22px]">
      {step?.kind === "changed"
        ? $_t("It is the same as in the message before it, so it stops here.")
        : $_t("It stops here.")}
    </p>
  {/if}
  {#if Object.keys(found).length}
    <Json title={$_t("Found on the way")} value={found} open={["ask", "remember", "log"].includes(step?.kind ?? "")} />
  {/if}
  {#if visit.came && !same}
    <Json title={$_t("The message came in like this")} value={visit.came.message} open={!went.length && !visit.sends} />
  {/if}
{/if}
