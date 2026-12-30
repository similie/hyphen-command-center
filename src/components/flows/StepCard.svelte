<script lang="ts">
  import { _t } from "$lib";
  import {
    CARD,
    outAt,
    outsAt,
    START,
    stepOf,
    wiresFrom,
  } from "$lib/flows/drawing";
  import { useStudio } from "$lib/flows/studio.svelte";
  import {
    nameOf,
    outWords,
    problemWords,
    startWords,
    summaryOf,
  } from "$lib/flows/words";
  import { Handle, Position, type NodeProps } from "@xyflow/svelte";
  import { ExclamationCircleOutline, PlusOutline } from "flowbite-svelte-icons";
  import StepIcon from "./StepIcon.svelte";
  /** One step on the canvas. Its size and the places of its dots are fixed, see CARD. */
  let { id, selected }: NodeProps = $props();

  const studio = useStudio();
  const step = $derived(stepOf(studio.shown, id));
  const outs = $derived(outsAt(studio.shown, id));
  const name = $derived(nameOf(studio.shown, id));
  const summary = $derived(
    step ? summaryOf(step, studio.around) : startWords(studio.shown, studio.around),
  );
  const state = $derived(studio.stateOf(id));
  const TONES = { plain: "text-muted", good: "text-brand-text", warn: "text-warn", bad: "text-offline" };
  const said = $derived.by(() => {
    if (studio.looking || studio.mode !== "draw") return undefined;
    const { problems, warnings } = studio.problemsOf(id);
    return problems[0] ?? warnings[0];
  });
</script>

<div
  class="flex size-full flex-col rounded-xl border bg-raised text-left {selected
    ? 'border-ink ring-1 ring-ink'
    : said || state?.tone === 'warn'
      ? 'border-warn'
      : state?.tone === 'bad'
        ? 'border-offline'
        : state?.tone === 'good' && studio.mode === 'try'
          ? 'border-on'
          : 'border-hairline hover:border-border-strong'} {state?.dim ? 'border-dashed' : ''}"
>
  <div class="flex items-center gap-3 px-3.5" style="height:{CARD.height - 2}px">
    <StepIcon kind={step?.kind ?? "start"} />
    <div class="min-w-0 flex-1">
      <p class="truncate text-sm/5 font-medium {state?.dim ? 'text-muted' : ''}">{name}</p>
      {#if said}
        <p class="flex items-center gap-1 text-[13px]/5 text-warn">
          <ExclamationCircleOutline class="size-4 flex-none" aria-hidden="true" />
          <span class="truncate">{problemWords(said)}</span>
        </p>
      {:else if state?.words}
        <p class="flex items-center gap-1 text-[13px]/5 {TONES[state.tone]}">
          {#if state.tone === "warn" || state.tone === "bad"}
            <ExclamationCircleOutline class="size-4 flex-none" aria-hidden="true" />
          {/if}
          <span class="truncate">{state.words}</span>
        </p>
      {:else}
        <p class="truncate text-[13px]/5 text-muted">{summary || " "}</p>
      {/if}
    </div>
  </div>
  {#if outs.length > 1}
    <ul class="border-t border-hairline text-[13px]/5 text-muted">
      {#each outs as out (out)}
        <li
          class="flex items-center justify-end truncate pr-4 pl-3.5"
          style="height:{CARD.out}px"
        >
          <span class="truncate">{outWords(step, out)}</span>
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if id !== START}
  <Handle
    type="target"
    position={Position.Left}
    class="flow-dot"
    style="top:{CARD.height / 2}px"
    aria-hidden="true"
  />
{/if}
{#each outs as out, i (out)}
  {@const y = outAt(outs.length, i)}
  {@const used = wiresFrom(studio.shown, id, out).length > 0}
  <Handle
    type="source"
    id={out || null}
    position={Position.Right}
    class="flow-dot"
    style="top:{y}px"
    aria-hidden="true"
  />
  <!-- A flow may well end where it sends or writes something down. Going on from there is for who looks at that step. -->
  {#if studio.editable && !used && (!["send", "log"].includes(step?.kind ?? "") || studio.one === id)}
    <span
      class="absolute flex -translate-y-1/2 items-center"
      style="left:{CARD.width + 8}px;top:{y}px"
    >
      <span aria-hidden="true" class="h-px w-4 bg-border-strong"></span>
      <button
        type="button"
        class="nodrag nopan grid {outs.length > 1 ? 'size-[26px]' : 'size-8'} place-items-center rounded-full border border-border-strong bg-raised text-ink hover:border-ink hover:bg-tint"
        title={step?.kind === "send" ? $_t("Go on with the answer") : $_t("Add a step")}
        aria-label={out
          ? $_t("Add a step after {name}, {way}", {
              values: { name, way: outWords(step, out) },
            })
          : $_t("Add a step after {name}", { values: { name } })}
        onclick={(event) => {
          event.stopPropagation();
          studio.adding = { after: id, out };
        }}
      >
        <PlusOutline class="size-4" aria-hidden="true" />
      </button>
    </span>
  {/if}
{/each}
<!-- One message can go to several places. With more ways out, the settings do this. -->
{#if studio.editable && studio.one === id && outs.length === 1 && wiresFrom(studio.shown, id).length}
  <button
    type="button"
    class="another nodrag nopan absolute right-0 flex h-7 items-center gap-1 rounded-full border border-border-strong bg-raised pr-3 pl-2 text-[13px] whitespace-nowrap text-ink hover:border-ink hover:bg-tint"
    style="top:{CARD.height + 3}px"
    onclick={(event) => {
      event.stopPropagation();
      studio.adding = { after: id, out: outs[0] };
    }}
  >
    <PlusOutline class="size-3.5" aria-hidden="true" />{$_t("Another step from here")}
  </button>
{/if}
