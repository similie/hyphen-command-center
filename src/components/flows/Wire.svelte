<script lang="ts">
  import { _t, type FlowWire } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { nameOf } from "$lib/flows/words";
  import {
    BaseEdge,
    EdgeLabel,
    getBezierPath,
    type EdgeProps,
  } from "@xyflow/svelte";
  import { CloseOutline, PlusOutline } from "flowbite-svelte-icons";
  /** The way from one step to the next, with a "+" in the middle. */
  let {
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    selected,
    data,
  }: EdgeProps = $props();

  const studio = useStudio();
  const wire = $derived(data?.wire as FlowWire);
  const [path, x, y] = $derived(
    getBezierPath({
      sourceX,
      sourceY,
      targetX,
      targetY,
      sourcePosition,
      targetPosition,
    }),
  );
  const values = $derived({
    from: nameOf(studio.shown, wire.from),
    to: nameOf(studio.shown, wire.to),
  });
  const round =
    "grid size-7 place-items-center rounded-full border bg-raised hover:border-ink hover:bg-tint hover:text-ink";
</script>

<BaseEdge {id} {path} interactionWidth={24} />
{#if studio.editable}
  <EdgeLabel {x} {y} transparent class="nodrag nopan flow-wire-tools">
    <span class="flex gap-1.5">
      <button
        type="button"
        class="{round} {selected
          ? 'border-ink text-ink'
          : 'border-hairline text-muted'}"
        title={$_t("Add a step here")}
        aria-label={$_t("Add a step between {from} and {to}", { values })}
        onclick={() => (studio.adding = { on: wire })}
      >
        <PlusOutline class="size-3.5" aria-hidden="true" />
      </button>
      {#if selected}
        <button
          type="button"
          class="{round} border-offline text-offline"
          title={$_t("Disconnect")}
          aria-label={$_t("Disconnect {from} from {to}", { values })}
          onclick={() => studio.cut(wire)}
        >
          <CloseOutline class="size-3.5" aria-hidden="true" />
        </button>
      {/if}
    </span>
  </EdgeLabel>
{/if}
