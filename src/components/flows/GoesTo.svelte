<script lang="ts">
  import { Button } from "$components/ui";
  import { _t } from "$lib";
  import { outsAt, stepOf, whyNoWire, wiresFrom } from "$lib/flows/drawing";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { nameOf, outWords, summaryOf } from "$lib/flows/words";
  import Remove from "./Remove.svelte";
  /** Where a message goes after a step. The same as the wires, in words. */
  let { id }: { id: string } = $props();

  const studio = useStudio();
  const step = $derived(stepOf(studio.shown, id));
  const outs = $derived(outsAt(studio.shown, id));
  const full = (other: string) => {
    const one = stepOf(studio.shown, other);
    return [nameOf(studio.shown, other), one && summaryOf(one, studio.around)]
      .filter(Boolean)
      .join(" · ");
  };
  const possible = (out: string) =>
    studio.shown.steps.filter(
      (one) => !whyNoWire(studio.shown, { from: id, out, to: one.id }),
    );
</script>

{#if outs.length}
  <section class="grid gap-3 border-t border-hairline pt-5">
    <h3 class="text-sm! font-medium!">{$_t("Goes on to")}</h3>
    {#each outs as out (out)}
      {@const wires = wiresFrom(studio.shown, id, out)}
      {@const others = possible(out)}
      {@const way = outWords(step, out)}
      <div class="grid gap-1.5">
        {#if outs.length > 1}<p class="text-[13px]/5 text-muted">{way}</p>{/if}
        {#each wires as wire (wire.to)}
          <div class="flex items-center gap-1">
            <button
              type="button"
              class="min-h-11 min-w-0 flex-1 truncate rounded-lg border border-hairline px-3 text-left text-sm hover:border-border-strong"
              onclick={() => studio.open(wire.to)}>{full(wire.to)}</button
            >
            {#if studio.editable}
              <Remove
                label={$_t("Disconnect {name}", { values: { name: full(wire.to) } })}
                onclick={() => studio.cut(wire)}
              />
            {/if}
          </div>
        {:else}
          {#if !studio.editable}
            <p class="text-[13px]/5 text-muted">{$_t("Nowhere")}</p>
          {/if}
        {/each}
        {#if studio.editable}
          <div class="grid gap-2 {others.length ? 'grid-cols-2' : ''}">
            <Button onclick={() => (studio.adding = { after: id, out })}
              >{wires.length ? $_t("Add another step") : $_t("Add a step")}</Button
            >
            {#if others.length}
              <select
                class="control min-w-0"
                aria-label={way
                  ? $_t("Connect {way} to a step", { values: { way } })
                  : $_t("Connect to a step")}
                value=""
                onchange={(event) => {
                  studio.join({ from: id, ...(out && { out }), to: event.currentTarget.value });
                  event.currentTarget.value = "";
                }}
              >
                <option value="">{$_t("Connect to…")}</option>
                {#each others as one (one.id)}
                  <option value={one.id}>{full(one.id)}</option>
                {/each}
              </select>
            {/if}
          </div>
        {/if}
      </div>
    {/each}
    {#if step?.kind === "send"}
      <p class="text-[13px]/5 text-muted">
        {$_t("Once it got through, the answer goes on. Without an answer, the message goes on as it was sent.")}
      </p>
    {:else if studio.editable}
      <p class="text-[13px]/5 text-muted">
        {$_t("A message can go on to several steps. Each gets its own copy.")}
      </p>
    {/if}
  </section>
{/if}
