<script lang="ts">
  import { Button, Field } from "$components/ui";
  import { _t, clock, type StoredMessage } from "$lib";
  import { nameOf, summaryOf } from "$lib/flows/words";
  import { trialState } from "$lib/flows/states";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { shortTopic } from "$lib/messages";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** Which message to try the flow with, and what comes of it. */
  const studio = useStudio();
  const trial = $derived(studio.trial);
  const result = $derived(trial.result);

  const reached = $derived(studio.shown.steps.filter(({ id }) => result?.steps[id]));
  const sends = $derived(
    reached.filter(({ id, kind }) => kind === "send" && result!.steps[id].visits.some((visit) => visit.sends)),
  );
  /** Where somebody has to do something. */
  const stuck = $derived(
    reached.flatMap(({ id }) => {
      const state = trialState(studio.shown, result!, id);
      return state?.tone === "bad" || (state?.tone === "warn" && !sends.some((one) => one.id === id))
        ? [{ id, ...state }]
        : [];
    }),
  );
  const when = (message: StoredMessage) => ago(message.receivedAt, $clock, $locale ?? undefined);
  const nameFor = ({ device }: StoredMessage) => device.name || device.identity;
  const write = () => {
    const { message } = trial;
    const content = message ? message.content : { payload: {} };
    trial.write(typeof content === "string" ? content : JSON.stringify(content, null, 2));
  };
  const writing = $derived(trial.written !== undefined);
</script>

{#snippet target(id: string, words: string, tone: string)}
  <li>
    <button
      type="button"
      class="block w-full rounded-lg border border-hairline px-3 py-2 text-left hover:border-border-strong"
      onclick={() => studio.open(id)}
    >
      <span class="block text-sm/5 font-medium">{nameOf(studio.shown, id)}</span>
      <span class="block text-[13px]/5 break-words {tone}">{words}</span>
    </button>
  </li>
{/snippet}

<div class="grid gap-1">
  <h2 tabindex="-1" data-settings class="outline-none">{$_t("Try it")}</h2>
  <p class="text-[13px]/5 text-muted">
    {$_t("A real message goes through your draft. Nothing is sent, and it runs again with every change.")}
  </p>
</div>

{#if trial.problem}
  <p class="text-[13px]/5 text-warn" role="alert">{trial.problem}</p>
{/if}
{#if result}
  <section class="grid gap-2" aria-live="polite">
    <h3 class="text-sm! font-medium!">
      {sends.length ? $_t("This would be sent") : $_t("Nothing would be sent")}
    </h3>
    {#if sends.length || stuck.length}
      <ul class="grid gap-1.5">
        {#each sends as step (step.id)}
          {@render target(step.id, summaryOf(step, studio.around), "text-muted")}
        {/each}
        {#each stuck as { id, words } (id)}{@render target(id, words, "text-warn")}{/each}
      </ul>
    {:else}
      <p class="text-[13px]/5 text-muted">
        {$_t("Choose a step to see what it did with the message.")}
      </p>
    {/if}
    {#if !result.taken && trial.message}
      <p class="text-[13px]/5 text-warn">
        {$_t("This flow doesn't get messages like this one. Look at its start.")}
      </p>
    {/if}
  </section>
{/if}

<section class="grid gap-3 border-t border-hairline pt-5">
  <h3 class="text-sm! font-medium!">{$_t("The message")}</h3>
  {#if trial.message}
    <div class="text-[13px]/5">
      <p class="font-medium">{nameFor(trial.message)} · {when(trial.message)}</p>
      <code class="block break-all text-muted">{trial.message.topic}</code>
    </div>
  {:else if trial.listed && !writing}
    <p class="text-[13px]/5 text-muted">
      {studio.shown.start.from.kind === "connection"
        ? $_t("In the last day there was no answer for this flow. You can write one yourself.")
        : $_t("In the last 30 days no message came in for this flow. You can write one yourself.")}
    </p>
  {/if}
  {#if writing}
    <Field
      label={$_t("What it says")}
      hint={$_t("Only for this trial. The stored message stays as it is.")}
    >
      {#snippet children(attributes)}
        <textarea
          {...attributes}
          class="control overflow-x-auto font-mono text-[13px]! whitespace-pre"
          rows={Math.min(18, Math.max(6, (trial.written ?? "").split("\n").length + 1))}
          autocapitalize="off"
          spellcheck="false"
          value={trial.written}
          oninput={(event) => trial.write(event.currentTarget.value)}
        ></textarea>
      {/snippet}
    </Field>
    {#if trial.message}
      <div>
        <Button onclick={() => trial.write(undefined)}>{$_t("Back to the real one")}</Button>
      </div>
    {/if}
  {:else if trial.listed}
    <div>
      <Button onclick={write}
        >{trial.message ? $_t("Change what it says") : $_t("Write a message")}</Button
      >
    </div>
  {/if}
</section>

{#if trial.messages.length > 1}
  <section class="grid gap-2 border-t border-hairline pt-5">
    <h3 class="text-sm! font-medium!">{$_t("Other messages")}</h3>
    <ul class="grid gap-1.5">
      {#each trial.messages as message (message.id)}
        {@const here = message.id === trial.message?.id}
        <li>
          <button
            type="button"
            class="block w-full rounded-lg border px-3 py-2 text-left text-[13px]/5 {here
              ? 'border-ink bg-tint'
              : 'border-hairline hover:border-border-strong'}"
            aria-pressed={here}
            onclick={() => trial.choose(message)}
          >
            <span class="flex justify-between gap-3">
              <span class="min-w-0 truncate font-medium">{nameFor(message)}</span>
              <span class="flex-none text-muted">{when(message)}</span>
            </span>
            <span class="block truncate text-muted"
              >{shortTopic(message.topic, message.device.identity)}</span
            >
          </button>
        </li>
      {/each}
    </ul>
    {#if trial.more}
      <div><Button onclick={() => trial.list()}>{$_t("Show older ones")}</Button></div>
    {/if}
  </section>
{/if}
