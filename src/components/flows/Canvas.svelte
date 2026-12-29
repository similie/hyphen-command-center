<script lang="ts">
  import { Toast } from "$components/toasts";
  import { _t, t, type FlowStepKind, type FlowWire } from "$lib";
  import {
    CARD,
    heightOf,
    outAt,
    outsAt,
    placesOf,
    START,
    stepOf,
    whyNoWire,
    wireId,
  } from "$lib/flows/drawing";
  import { messageWords } from "$lib/flows/states";
  import { useStudio } from "$lib/flows/studio.svelte";
  import {
    nameOf,
    problemWords,
    startWords,
    summaryOf,
  } from "$lib/flows/words";
  import {
    Background,
    BackgroundVariant,
    Position,
    SvelteFlow,
    useSvelteFlow,
    type Connection,
    type Edge,
    type Node,
    type SvelteFlowProps,
  } from "@xyflow/svelte";
  import "@xyflow/svelte/base.css";
  import {
    ExpandOutline,
    MinusOutline,
    ObjectsColumnOutline,
    PlusOutline,
  } from "flowbite-svelte-icons";
  import { onMount, tick, untrack } from "svelte";
  import StepCard from "./StepCard.svelte";
  import { STEP_DATA } from "./StepList.svelte";
  import Wire from "./Wire.svelte";
  /**
   * The drawing on its canvas. It is always made from the studio's drawing,
   * and everything somebody does here goes back there first.
   */
  let {
    covered,
    onpress,
  }: {
    /** How much of each side is under a panel. */
    covered: { left: number; right: number };
    /** Somebody pressed a card, and didn't drag it. */
    onpress: (id: string) => void;
  } = $props();

  const studio = useStudio();
  const view = useSvelteFlow();
  /** While a card is being dragged. The drawing changes when it is let go. */
  let dragged = $state.raw<Record<string, { x: number; y: number }>>({});
  let element = $state<HTMLElement>();

  const DOT = 16;
  const describe = (id: string) => {
    const step = stepOf(studio.shown, id);
    const { problems, warnings } = studio.problemsOf(id);
    const state = studio.stateOf(id);
    const said = state ? [state.words] : [...problems, ...warnings].map(problemWords);
    const summary = step ? summaryOf(step, studio.around) : startWords(studio.shown, studio.around);
    return [nameOf(studio.shown, id), summary, ...said].filter(Boolean).join(". ");
  };
  const nodes = $derived.by((): Node[] => {
    const { shown, chosen } = studio;
    const places = placesOf(shown);
    return [START, ...shown.steps.map(({ id }) => id)].map((id) => {
      const outs = outsAt(shown, id);
      const size = { width: CARD.width, height: heightOf(shown, id) };
      const dot = { width: DOT, height: DOT };
      return {
        id,
        type: "card",
        position: dragged[id] ?? places[id],
        ...size,
        measured: size,
        // They are always at the same place, so nothing has to be measured.
        handles: [
          ...(id === START
            ? []
            : [{ type: "target" as const, position: Position.Left, x: -DOT / 2, y: CARD.height / 2 - DOT / 2, ...dot }]),
          ...outs.map((out, i) => ({
            type: "source" as const,
            id: out || null,
            position: Position.Right,
            x: CARD.width - DOT / 2,
            y: outAt(outs.length, i) - DOT / 2,
            ...dot,
          })),
        ],
        selected: chosen.includes(id),
        ariaLabel: describe(id),
        domAttributes: { "aria-roledescription": $_t("step") },
        data: {},
      };
    });
  });
  const edges = $derived.by((): Edge[] => {
    const { shown, wire: chosen } = studio;
    return shown.wires
      .filter(({ from, out = "", to }) => outsAt(shown, from).includes(out) && stepOf(shown, to))
      .map((wire) => ({
        id: wireId(wire),
        type: "wire",
        source: wire.from,
        sourceHandle: wire.out ?? null,
        target: wire.to,
        selected: !!chosen && wireId(chosen) === wireId(wire),
        ariaLabel: [
          $_t("From {from} to {to}", {
            values: { from: nameOf(shown, wire.from), to: nameOf(shown, wire.to) },
          }),
          ...(studio.countOn(wire) === undefined ? [] : [messageWords(studio.countOn(wire)!)]),
        ].join(". "),
        domAttributes: { "aria-roledescription": $_t("wire") },
        data: { wire },
      }));
  });

  type Handler<K extends keyof SvelteFlowProps> = NonNullable<SvelteFlowProps[K]>;
  const nodesChange: Handler<"onnodeschange"> = (changes) => {
    const chosen = new Set(studio.chosen);
    const moved: typeof dragged = {};
    let held = false;
    for (const change of changes) {
      if (change.type === "select") {
        if (change.selected) chosen.add(change.id);
        else chosen.delete(change.id);
      }
      if (change.type === "position" && change.position) {
        moved[change.id] = change.position;
        held ||= !!change.dragging;
      }
    }
    changes.clear();
    if ([...chosen].join() !== studio.chosen.join()) {
      if (chosen.size) studio.wire = undefined;
      studio.chosen = [...chosen];
    }
    if (!Object.keys(moved).length || !studio.editable) return;
    if (held) dragged = { ...dragged, ...moved };
    // The arrow keys move a card a little each time, and that is one move.
    else studio.place(moved, "arrows");
  };
  const edgesChange: Handler<"onedgeschange"> = (changes) => {
    for (const change of changes) {
      if (change.type !== "select") continue;
      const wire = studio.shown.wires.find((one) => wireId(one) === change.id);
      if (change.selected) studio.wire = wire;
      else if (studio.wire && wireId(studio.wire) === change.id)
        studio.wire = undefined;
    }
    changes.clear();
  };
  const letGo = () => {
    studio.place(dragged);
    dragged = {};
  };

  const wireOf = ({ source, sourceHandle, target }: Connection | Edge): FlowWire => ({
    from: source,
    ...(sourceHandle && { out: sourceHandle }),
    to: target,
  });
  const WHY: Record<string, string> = {
    itself: "A step can't go on to itself",
    twice: "These two are connected already",
    circle: "This would go back to an earlier step, so a message would never get out",
  };
  const join: Handler<"onbeforeconnect"> = (connection) => {
    studio.join(wireOf(connection));
    // The canvas draws it when it is in the drawing.
    return false as any;
  };
  /** The card at a point of the window, or the id of a wire. */
  const under = ({ x, y }: { x: number; y: number }, what: "node" | "edge") =>
    document
      .elementsFromPoint(x, y)
      .map((one) => one.closest(`.svelte-flow__${what}`)?.getAttribute("data-id"))
      .find(Boolean);
  const connectEnd: Handler<"onconnectend"> = (event, state) => {
    const { fromHandle, toNode, isValid, to } = state;
    if (isValid || fromHandle?.type !== "source") return;
    const from = fromHandle.nodeId;
    const out = fromHandle.id ?? "";
    const { clientX: x, clientY: y } =
      "changedTouches" in event ? event.changedTouches[0] : event;
    // Letting go anywhere on a card is good enough.
    const card = toNode?.id ?? under({ x, y }, "node");
    if (card) {
      const why = studio.join({ from, ...(out && { out }), to: card });
      if (why && WHY[why]) Toast.warning(t(WHY[why]), 5000);
      return;
    }
    if (to)
      studio.adding = { after: from, out, at: { x: to.x, y: to.y - CARD.height / 2 } };
  };

  // ---------- a step from the list
  const isStep = (event: DragEvent) => event.dataTransfer?.types.includes(STEP_DATA);
  const drop = (event: DragEvent) => {
    const kind = event.dataTransfer?.getData(STEP_DATA) as FlowStepKind | "";
    if (!kind || !studio.editable) return;
    event.preventDefault();
    const point = { x: event.clientX, y: event.clientY };
    const wire = under(point, "edge");
    const on = studio.shown.wires.find((one) => wireId(one) === wire);
    const { x, y } = view.screenToFlowPosition(point);
    const at = { x: x - CARD.width / 2, y: y - CARD.height / 2 };
    if (on) studio.add(kind, { on });
    else studio.add(kind, studio.shown.steps.length ? { at } : { after: START, at });
  };

  // ---------- what is in view
  const smooth = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 200;
  const px = (pixels: number) => `${pixels}px` as const;
  const padding = $derived({
    left: px(covered.left + 32),
    right: px(covered.right + 56),
    top: px(32),
    bottom: px(84),
  });
  const showAll = () =>
    view.fitView({ padding, maxZoom: 1, duration: smooth() });
  /** Small enough to see it all, but never too small to read. Then it starts at the left. */
  const READABLE = 0.85;
  const begin = (least = READABLE, duration = 0) => {
    if (!element) return;
    const { shown } = studio;
    const cards = Object.entries(placesOf(shown));
    const left = Math.min(...cards.map(([, { x }]) => x));
    const top = Math.min(...cards.map(([, { y }]) => y));
    const width = Math.max(...cards.map(([, { x }]) => x)) + CARD.width - left;
    const height =
      Math.max(...cards.map(([id, { y }]) => y + heightOf(shown, id))) - top;
    const room = {
      x: element.clientWidth - covered.left - covered.right - 88,
      y: element.clientHeight - 116,
    };
    const zoom = Math.max(
      least,
      Math.min(1, room.x / width, room.y / height),
    );
    void view.setViewport({
      // There is room on the right for what comes next.
      x: covered.left + 32 - left * zoom,
      y: 32 + Math.max(0, room.y - height * zoom) / 2 - top * zoom,
      zoom,
    }, { duration });
  };
  onMount(() => begin());
  // Trying and watching open a panel. What it covers is what people want to see then.
  let before = studio.mode;
  $effect(() => {
    const { mode } = studio;
    if (mode === before) return;
    before = mode;
    if (mode !== "draw")
      void tick().then(() => begin(0.7, smooth()));
  });
  // A card that was just added or chosen elsewhere can be out of sight or under a panel.
  $effect(() => {
    const id = studio.one;
    if (!id || !element) return;
    untrack(() => {
      const { x, y } = placesOf(studio.shown)[id];
      const zoom = view.getZoom();
      const at = view.getViewport();
      const box = element!.getBoundingClientRect();
      const left = x * zoom + at.x;
      const top = y * zoom + at.y;
      const right = left + (CARD.width + 60) * zoom;
      const bottom = top + heightOf(studio.shown, id) * zoom;
      // Only as far as it has to, so the cards around it stay in sight.
      const over = (from: number, to: number, low: number, high: number) =>
        from < low ? low - from : to > high ? Math.max(low - from, high - to) : 0;
      const dx = over(left, right, covered.left + 24, box.width - covered.right - 16);
      const dy = over(top, bottom, 24, box.height - 84);
      if (!dx && !dy) return;
      void view.setViewport(
        { x: at.x + dx, y: at.y + dy, zoom },
        { duration: smooth() },
      );
    });
  });

  const tool =
    "grid size-11 place-items-center text-ink hover:bg-tint disabled:opacity-45";
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="canvas"
  bind:this={element}
  ondragover={(event) => isStep(event) && event.preventDefault()}
  ondrop={drop}
>
  <SvelteFlow
    {nodes}
    {edges}
    nodeTypes={{ card: StepCard }}
    edgeTypes={{ wire: Wire }}
    minZoom={0.25}
    maxZoom={1.6}
    panOnScroll
    zoomOnDoubleClick={false}
    connectionRadius={36}
    deleteKey={null}
    elevateNodesOnSelect={false}
    nodesDraggable={studio.editable}
    nodesConnectable={studio.editable}
    attributionPosition="bottom-right"
    isValidConnection={(connection) =>
      !whyNoWire(studio.drawing, wireOf(connection))}
    ariaLabelConfig={{
      "node.a11yDescription.default": $_t(
        "Press Enter to open its settings. Then the arrow keys move it, Delete removes it and Escape closes it.",
      ),
      "edge.a11yDescription.default": $_t(
        "Press Enter to choose this wire. Then Delete removes it.",
      ),
      "node.a11yDescription.ariaLiveMessage": () => $_t("Moved"),
      "handle.ariaLabel": $_t("Drag from here to another step"),
    }}
    onnodeschange={nodesChange}
    onedgeschange={edgesChange}
    onnodedragstop={() => letGo()}
    onnodeclick={({ node }) => onpress(node.id)}
    onselectiondragstop={() => letGo()}
    onbeforeconnect={join}
    onconnectend={connectEnd}
  >
    <Background
      variant={BackgroundVariant.Dots}
      gap={24}
      size={1.5}
      patternColor="var(--color-hairline)"
    />
  </SvelteFlow>
  <div
    class="absolute bottom-5 z-10 flex divide-x divide-hairline overflow-hidden rounded-lg border border-hairline bg-raised"
    style="left:{covered.left + 20}px"
    role="group"
    aria-label={$_t("The canvas")}
  >
    <button
      type="button"
      class={tool}
      title={$_t("Zoom out")}
      aria-label={$_t("Zoom out")}
      onclick={() => view.zoomOut({ duration: smooth() })}
      ><MinusOutline class="size-4" aria-hidden="true" /></button
    >
    <button
      type="button"
      class={tool}
      title={$_t("Zoom in")}
      aria-label={$_t("Zoom in")}
      onclick={() => view.zoomIn({ duration: smooth() })}
      ><PlusOutline class="size-4" aria-hidden="true" /></button
    >
    <button
      type="button"
      class={tool}
      title={$_t("Show everything")}
      aria-label={$_t("Show everything")}
      onclick={showAll}
      ><ExpandOutline class="size-4" aria-hidden="true" /></button
    >
    {#if studio.editable}
      <button
        type="button"
        class={tool}
        title={$_t("Tidy up")}
        aria-label={$_t("Tidy up")}
        onclick={async () => {
          studio.tidy();
          await Promise.resolve();
          requestAnimationFrame(() => void showAll());
        }}><ObjectsColumnOutline class="size-4" aria-hidden="true" /></button
      >
    {/if}
  </div>
</div>

<style>
  .canvas {
    position: absolute;
    inset: 0;
  }
  .canvas :global(.svelte-flow) {
    --xy-background-color: transparent;
    --xy-edge-stroke: var(--color-border-strong);
    --xy-edge-stroke-width: 1.5;
    --xy-edge-stroke-selected: var(--color-ink);
    --xy-connectionline-stroke: var(--color-on);
    --xy-connectionline-stroke-width: 2;
    --xy-attribution-background-color: transparent;
    --xy-selection-background-color: color-mix(
      in srgb,
      var(--color-on) 12%,
      transparent
    );
    --xy-selection-border: 1px solid var(--color-on);
    color-scheme: inherit;
  }
  .canvas :global(.svelte-flow__node) {
    border-radius: 12px;
  }
  .canvas :global(.svelte-flow__edge:hover .svelte-flow__edge-path) {
    stroke: var(--color-ink);
  }
  .canvas :global(.flow-dot) {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2px solid var(--color-border-strong);
    background: var(--color-raised);
  }
  /* Easier to hit than it looks. */
  .canvas :global(.flow-dot::after) {
    content: "";
    position: absolute;
    inset: -9px;
  }
  .canvas :global(:is(.flow-dot:hover, .flow-dot.connectingto, .flow-dot.connectingfrom)) {
    border-color: var(--color-on);
    background: var(--color-on);
  }
  .canvas :global(.svelte-flow__attribution) {
    font-size: 11px;
  }
  .canvas :global(.svelte-flow__attribution a) {
    color: var(--color-muted);
  }
</style>
