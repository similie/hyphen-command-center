<script lang="ts">
  import { Button, Tabs } from "$components/ui";
  import { _t, type FlowStep, type FlowStepKind } from "$lib";
  import { stepOf } from "$lib/flows/drawing";
  import { KINDS } from "$lib/flows/kinds";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { nameOf, outWords, problemWords } from "$lib/flows/words";
  import { CloseOutline } from "flowbite-svelte-icons";
  import type { Component } from "svelte";
  import ChangedForm from "./forms/ChangedForm.svelte";
  import CodeForm from "./forms/CodeForm.svelte";
  import ConditionForm from "./forms/ConditionForm.svelte";
  import DecodeForm from "./forms/DecodeForm.svelte";
  import EachForm from "./forms/EachForm.svelte";
  import FieldsForm from "./forms/FieldsForm.svelte";
  import LogForm from "./forms/LogForm.svelte";
  import PathsForm from "./forms/PathsForm.svelte";
  import RememberForm from "./forms/RememberForm.svelte";
  import SendForm from "./forms/SendForm.svelte";
  import SetForm from "./forms/SetForm.svelte";
  import TimingForm from "./forms/TimingForm.svelte";
  import { messageWords } from "$lib/flows/states";
  import GoesTo from "./GoesTo.svelte";
  import LivePanel from "./LivePanel.svelte";
  import StartForm from "./StartForm.svelte";
  import StepIcon from "./StepIcon.svelte";
  import StepLive from "./StepLive.svelte";
  import StepTrial from "./StepTrial.svelte";
  import TryPanel from "./TryPanel.svelte";
  import WhatIsLeft from "./WhatIsLeft.svelte";
  /** The settings of what is chosen, or what is left to do. */
  const FORMS: Record<FlowStepKind, Component<{ step: FlowStep }>> = {
    fields: FieldsForm,
    set: SetForm,
    decode: DecodeForm,
    code: CodeForm,
    condition: ConditionForm,
    paths: PathsForm,
    each: EachForm,
    changed: ChangedForm,
    wait: TimingForm,
    pace: TimingForm,
    collect: TimingForm,
    ask: SendForm,
    send: SendForm,
    remember: RememberForm,
    log: LogForm,
  };
  const studio = useStudio();
  const id = $derived(studio.one);
  const step = $derived(studio.step);
  const wire = $derived(studio.wire);
  const Form = $derived(step && FORMS[step.kind]);
  const said = $derived.by(() => {
    if (!id || studio.looking) return [];
    const { problems, warnings } = studio.problemsOf(id);
    return [...problems, ...warnings];
  });
</script>

{#snippet head(title: string, kind?: FlowStepKind | "start", about?: string)}
  <div class="flex items-start gap-3">
    {#if kind}<StepIcon {kind} />{/if}
    <div class="min-w-0 flex-1">
      <h2 tabindex="-1" data-settings class="outline-none break-words">
        {title}
      </h2>
      {#if about}<p class="text-[13px]/5 text-muted">{about}</p>{/if}
    </div>
    <button
      type="button"
      class="-mt-2 -mr-2.5 grid size-11 flex-none place-items-center rounded-lg text-muted hover:text-ink"
      aria-label={$_t("Close")}
      title={$_t("Close")}
      onclick={() => studio.choose()}
      ><CloseOutline class="size-5" aria-hidden="true" /></button
    >
  </div>
{/snippet}

{#if wire}
  {@const way = outWords(stepOf(studio.shown, wire.from), wire.out ?? "")}
  {@render head(
    $_t("From {from} to {to}", {
      values: {
        from: nameOf(studio.shown, wire.from),
        to: nameOf(studio.shown, wire.to),
      },
    }),
    undefined,
    way && $_t("For \"{way}\"", { values: { way } }),
  )}
  {#if studio.countOn(wire) !== undefined}
    <p class="text-sm">
      {studio.mode === "live"
        ? $_t("{messages} went along here in {hours, plural, one {the last hour} other {the last # hours}}.", {
            values: { messages: messageWords(studio.countOn(wire)!), hours: studio.live.hours },
          })
        : $_t("{messages} went along here.", {
            values: { messages: messageWords(studio.countOn(wire)!) },
          })}
    </p>
  {/if}
  {#if studio.editable}
    <div class="flex flex-wrap gap-2.5">
      <Button onclick={() => (studio.adding = { on: wire })}
        >{$_t("Add a step here")}</Button
      >
      <Button kind="destructive" onclick={() => studio.cut(wire)}
        >{$_t("Disconnect")}</Button
      >
    </div>
  {/if}
{:else if studio.chosen.length > 1}
  {@render head(
    $_t("{count} chosen", { values: { count: studio.chosen.length } }),
    undefined,
    $_t("Drag one of them to move them all."),
  )}
  {#if studio.editable}
    <div>
      <Button kind="destructive" onclick={() => studio.removeChosen()}
        >{$_t("Delete the steps")}</Button
      >
    </div>
  {/if}
{:else if id}
  {#key `${id} ${studio.looking?.id ?? ""}`}
    {@render head(
      nameOf(studio.shown, id),
      step?.kind ?? "start",
      $_t(
        step
          ? KINDS[step.kind].about
          : studio.shown.start.from.kind === "connection"
            ? "This flow starts with one"
            : "Every flow starts with one",
      ),
    )}
    {#if studio.mode !== "draw"}
      <Tabs
        label={$_t("This step")}
        panel="step-part"
        tabs={[
          { value: "now", label: studio.mode === "try" ? $_t("With this message") : $_t("What went through") },
          { value: "settings", label: $_t("Settings") },
        ]}
        bind:current={studio.tab}
      />
    {/if}
    {#if studio.mode !== "draw" && studio.tab === "now"}
      <div id="step-part" role="tabpanel" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        {#if studio.mode === "try"}
          {#key id}<StepTrial {id} />{/key}
        {:else}<StepLive {id} />{/if}
      </div>
    {:else}
      <div id="step-part" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5" role={studio.mode === "draw" ? undefined : "tabpanel"}>
        {#if said.length}
          <ul class="grid gap-1 rounded-lg border border-warn px-3 py-2.5 text-[13px]/5 text-warn">
            {#each said as problem, i (i)}<li>{problemWords(problem)}</li>{/each}
          </ul>
        {/if}
        {#if step && Form}
          <Form {step} />
        {:else}
          <StartForm />
        {/if}
        <GoesTo {id} />
        {#if step}
          <section class="grid gap-4 border-t border-hairline pt-5">
            <div class="grid gap-1.5">
              <label for="step-name" class="text-[13px]/[18px] text-muted"
                >{$_t("Name of this step (optional)")}</label
              >
              <input
                id="step-name"
                class="control"
                maxlength="100"
                placeholder={$_t(KINDS[step.kind].title)}
                readonly={!studio.editable}
                value={step.title ?? ""}
                oninput={(event) => studio.rename(id, event.currentTarget.value)}
              />
            </div>
            {#if studio.editable}
              <div class="flex flex-wrap gap-2.5">
                <Button onclick={() => studio.copy(id)}>{$_t("Duplicate")}</Button>
                <Button kind="destructive" onclick={() => studio.remove([id])}
                  >{$_t("Delete")}</Button
                >
              </div>
            {/if}
          </section>
        {/if}
      </div>
    {/if}
  {/key}
{:else if studio.mode === "try" && !studio.looking}
  <TryPanel />
{:else if studio.mode === "live" && !studio.looking}
  <LivePanel />
{:else}
  <WhatIsLeft />
{/if}
