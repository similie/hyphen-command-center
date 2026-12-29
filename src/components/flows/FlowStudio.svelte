<script lang="ts">
  import { beforeNavigate, goto } from "$app/navigation";
  import { Toast } from "$components/toasts";
  import { Button, Dialog, Message } from "$components/ui";
  import { _t, t } from "$lib";
  import { setStudio, type Studio } from "$lib/flows/studio.svelte";
  import { SvelteFlowProvider } from "@xyflow/svelte";
  import { onMount, tick } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import Canvas from "./Canvas.svelte";
  import FlowHead from "./FlowHead.svelte";
  import StepList from "./StepList.svelte";
  import StepPanel from "./StepPanel.svelte";
  /** One flow: the canvas, the steps to choose from and the settings. */
  let {
    studio,
    onagain,
  }: {
    studio: Studio;
    /** Reads the flow again, as somebody else left it. */
    onagain: () => void;
  } = $props();
  // svelte-ignore state_referenced_locally
  setStudio(studio);

  const beside = new MediaQuery("(min-width: 900px)");
  const wide = new MediaQuery("(min-width: 1280px)");
  const list = $derived(wide.current && studio.editable && studio.mode === "draw");
  const settings = $derived(
    studio.chosen.length > 0 || !!studio.wire || studio.mode !== "draw",
  );
  const width = $derived(settings ? 380 : 300);
  const covered = $derived({
    left: list ? 252 : 0,
    right: beside.current ? width + 20 : 0,
  });
  let panel = $state<HTMLElement>();
  let stage = $state<HTMLElement>();

  onMount(() => {
    void studio.listen();
    void studio.look();
    return () => studio.stop();
  });
  $effect(() => {
    if (!studio.opened) return;
    void tick().then(() => {
      const title = panel?.querySelector<HTMLElement>("[data-settings]");
      title?.focus({ preventScroll: beside.current });
      if (!beside.current) panel?.scrollIntoView({ block: "start" });
      else panel?.scrollTo({ top: 0 });
    });
  });

  let were = false;
  $effect(() => {
    if (were && !settings && !beside.current)
      stage?.scrollIntoView({ block: "nearest" });
    were = settings;
  });

  // ---------- keys
  const writes = (target: EventTarget | null) =>
    target instanceof Element && !!target.closest("input, textarea, select, dialog");
  /** On the canvas. */
  const canvasKey = (event: KeyboardEvent) => {
    if (writes(event.target)) return;
    const card = (event.target as Element).closest?.(".svelte-flow__node");
    // Its own buttons do what they say.
    const onCard = card === event.target;
    if (event.key === "Enter" && onCard) {
      event.preventDefault();
      studio.open(card!.getAttribute("data-id")!);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      studio.removeChosen();
    } else if (event.key === "Escape") studio.choose();
  };
  /** In the settings: Escape goes back to the card. */
  const panelKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if ((event.target as Element).closest("dialog")) return;
    const { one } = studio;
    studio.choose();
    const card = one && stage?.querySelector<HTMLElement>(`[data-id="${CSS.escape(one)}"]`);
    if (card) card.focus({ preventScroll: true });
  };
  const key = (event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    const letter = event.key.toLowerCase();
    if (letter === "s") {
      event.preventDefault();
      void studio.save();
    }
    // In a field the browser undoes what was typed.
    if (writes(event.target)) return;
    if (letter === "z" || letter === "y") {
      event.preventDefault();
      if (letter === "y" || event.shiftKey) studio.redo();
      else studio.undo();
    }
  };

  // ---------- leaving
  let leaving = $state<URL>();
  let sure = false;
  beforeNavigate(({ cancel, to, willUnload }) => {
    if (sure || !studio.unsaved) return;
    cancel();
    if (willUnload) return void studio.save();
    const url = to?.url;
    void studio.save().then((saved) => {
      if (saved && url) return goto(url);
      leaving = url;
      Toast.warning(t("Your changes are not saved yet."), 5000);
    });
  });
  const leave = () => {
    sure = true;
    void goto(leaving!);
  };
</script>

<svelte:window onkeydown={key} />
<svelte:document
  onvisibilitychange={() => {
    if (document.hidden && studio.saving === "waiting") void studio.save();
  }}
/>

{#snippet way()}
  {#if leaving}<Button kind="destructive" onclick={leave}
      >{$_t("Leave without them")}</Button
    >{/if}
{/snippet}

<FlowHead />
{#if studio.looking}
  {@const version = studio.looking}
  <div
    class="flex flex-none flex-wrap items-center justify-between gap-x-6 gap-y-2.5 border-b border-hairline bg-tint px-5 py-2.5"
    role="status"
  >
    <p class="text-sm">
      {$_t("You are looking at version {number}. Your draft is still there.", {
        values: { number: version.number },
      })}
    </p>
    <div class="flex flex-wrap gap-2.5">
      <Button onclick={() => studio.view()}>{$_t("Back to the draft")}</Button>
      <Button onclick={() => studio.take(version)}
        >{$_t("Make it the draft")}</Button
      >
      {#if version.id !== studio.flow.version}
        <Button
          onclick={async () => {
            const { number } = version;
            if (await studio.run(version)) {
              studio.view();
              Toast.success(t("Version {number} runs again", { values: { number } }), 4000);
            } else Toast.error(studio.problem);
          }}>{$_t("Run it again")}</Button
        >
      {/if}
    </div>
  </div>
{/if}
{#if studio.saving === "clash"}
  <div class="flex-none px-5 pt-4">
    <Message kind="problem" title={$_t("Somebody else changed this flow")}>
      {$_t("Keep one of the two. The other one is lost.")}
      {#snippet actions()}
        <Button onclick={onagain}>{$_t("Show theirs")}</Button>
        <Button kind="destructive" onclick={() => studio.save(true)}
          >{$_t("Keep mine")}</Button
        >
        {@render way()}
      {/snippet}
    </Message>
  </div>
{:else if studio.saving === "failed"}
  <div class="flex-none px-5 pt-4">
    <Message kind="problem" title={$_t("Your changes are not saved")}>
      {studio.problem}
      {#snippet actions()}
        <Button onclick={() => studio.save()}>{$_t("Try again")}</Button>
        {@render way()}
      {/snippet}
    </Message>
  </div>
{/if}

<div class="work">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="stage" bind:this={stage} onkeydown={canvasKey}>
    <SvelteFlowProvider><Canvas
        {covered}
        onpress={(id) => {
          // The settings are below the canvas there.
          if (!beside.current) studio.open(id);
        }}
      /></SvelteFlowProvider>
  </div>
  {#if list}
    <aside class="list" aria-label={$_t("Steps to add")}>
      <StepList dragging onpick={(kind) => studio.add(kind, studio.next())} />
    </aside>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <section
    class="panel"
    style="--width:{width}px"
    bind:this={panel}
    aria-label={$_t("Settings")}
    onkeydown={panelKey}
  >
    {#if studio.editable && !wide.current && !settings}
      <div>
        <Button onclick={() => (studio.adding = studio.next())}
          >{$_t("Add a step")}</Button
        >
      </div>
    {/if}
    <StepPanel />
  </section>
</div>

{#if studio.adding}
  {@const spot = studio.adding}
  <Dialog
    open
    title={$_t("Add a step")}
    onclose={() => {
      // Not when a step was chosen: then something else can be open already.
      if (studio.adding === spot) studio.adding = undefined;
    }}
  >
    <div class="grid gap-5">
      <StepList onpick={(kind) => studio.add(kind, spot)} />
    </div>
  </Dialog>
{/if}

<style>
  .work {
    display: flex;
    position: relative;
    flex: 1;
    flex-direction: column;
  }
  /* The navigation stays at the top. */
  .stage,
  .panel {
    scroll-margin-top: 110px;
  }
  .stage {
    position: relative;
    flex: none;
    height: 460px;
    border-bottom: 1px solid var(--color-hairline);
  }
  .panel {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
    align-content: start;
    padding: 20px;
  }
  @media (min-width: 900px) {
    .work {
      min-height: 560px;
    }
    .stage {
      position: absolute;
      inset: 0;
      height: auto;
      border: 0;
    }
    .panel,
    .list {
      position: absolute;
      z-index: 5;
      top: 20px;
      max-height: calc(100% - 40px);
      overflow-y: auto;
      border: 1px solid var(--color-hairline);
      border-radius: 12px;
      background: var(--color-raised);
      scrollbar-width: thin;
      scrollbar-color: var(--color-border-strong) transparent;
    }
    .panel {
      right: 20px;
      width: var(--width);
    }
    .list {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
      align-content: start;
      left: 20px;
      width: 232px;
      /* The buttons of the canvas are below it. */
      max-height: calc(100% - 100px);
      padding: 12px 10px;
    }
  }
</style>
