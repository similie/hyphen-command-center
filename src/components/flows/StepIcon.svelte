<script lang="ts">
  import type { FlowStepKind } from "$lib";
  import {
    ArrowsRepeatOutline,
    BookmarkOutline,
    CodeBranchOutline,
    CodeForkOutline,
    CodeOutline,
    ClockOutline,
    EditOutline,
    FilterOutline,
    ForwardOutline,
    InboxOutline,
    LayersOutline,
    LockOpenOutline,
    MessagesOutline,
    PaperPlaneOutline,
    PlusOutline,
    TerminalOutline,
  } from "flowbite-svelte-icons";
  import type { Component } from "svelte";
  /** The picture of a step. The words next to it say the same. */
  let { kind, small = false }: { kind: FlowStepKind | "start"; small?: boolean } =
    $props();
  const ICONS: Record<FlowStepKind | "start", Component<any>> = {
    start: InboxOutline,
    send: PaperPlaneOutline,
    fields: EditOutline,
    set: PlusOutline,
    decode: LockOpenOutline,
    code: CodeOutline,
    condition: CodeBranchOutline,
    paths: CodeForkOutline,
    each: ArrowsRepeatOutline,
    changed: FilterOutline,
    wait: ClockOutline,
    pace: ForwardOutline,
    collect: LayersOutline,
    ask: MessagesOutline,
    remember: BookmarkOutline,
    log: TerminalOutline,
  };
  const Icon = $derived(ICONS[kind]);
</script>

<span
  aria-hidden="true"
  class="grid flex-none place-items-center rounded-lg bg-tint text-brand-text {small
    ? 'size-8'
    : 'size-9'}"
>
  <Icon class="size-[18px]" />
</span>
