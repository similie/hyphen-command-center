<script lang="ts" module>
  /** What a step carries while it is dragged onto the canvas. */
  export const STEP_DATA = "application/x-hyphen-step";
</script>

<script lang="ts">
  import { _t, type FlowStepKind } from "$lib";
  import { GROUPS } from "$lib/flows/kinds";
  import StepIcon from "./StepIcon.svelte";
  /** The steps there are. A click adds one, and it can be dragged as well. */
  let {
    onpick,
    dragging = false,
  }: { onpick: (kind: FlowStepKind) => void; dragging?: boolean } = $props();
</script>

{#each GROUPS as { title, kinds } (title)}
  <section aria-label={$_t(title)} class="min-w-0">
    <svelte:element
      this={dragging ? "h2" : "h3"}
      class="mb-1 text-[13px]/5! font-normal! text-muted {dragging ? 'px-1.5' : ''}"
      >{$_t(title)}</svelte:element
    >
    <ul class={dragging ? "grid" : "grid gap-1.5"}>
      {#each kinds as { kind, title, about } (kind)}
        <li>
          <button
            type="button"
            class="flex w-full items-center gap-2.5 rounded-lg text-left hover:bg-tint {dragging
              ? 'min-h-10 cursor-grab px-1.5 py-1'
              : 'min-h-11 border border-hairline px-2 py-1.5 hover:border-border-strong'}"
            title={dragging ? $_t(about) : undefined}
            draggable={dragging}
            ondragstart={(event) => {
              event.dataTransfer?.setData(STEP_DATA, kind);
              if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
            }}
            onclick={() => onpick(kind)}
          >
            <StepIcon {kind} small />
            <span class="min-w-0">
              <span class="block text-sm/5 font-medium">{$_t(title)}</span>
              {#if !dragging}<span class="block text-[13px]/5 text-muted"
                  >{$_t(about)}</span
                >{/if}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  </section>
{/each}
