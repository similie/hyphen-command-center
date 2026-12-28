<script lang="ts" generics="T">
  import { Button, Message, Panel } from "$components/ui";
  import { _t, returned } from "$lib";
  import { onMount, untrack, type Snippet } from "svelte";
  /** Loads what a page shows: grey lines first, and a way back when it fails. */
  let {
    load,
    live = true,
    children,
  }: {
    load: () => Promise<T>;
    /** Stays up to date by itself. Not for a form: that would undo what was typed. */
    live?: boolean;
    children: Snippet<[T, () => Promise<void>]>;
  } = $props();

  const EVERY = 60_000;
  let data = $state.raw<T>();
  let failed = $state(false);
  let asked = 0;
  const again = async () => {
    const mine = ++asked;
    try {
      const found = await load();
      if (mine !== asked) return;
      data = found;
      failed = false;
    } catch (error) {
      if (mine !== asked) return;
      console.error("Error loading:", error);
      failed = true;
    }
  };
  onMount(() => {
    again();
    if (!live) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") again();
    }, EVERY);
    return () => clearInterval(timer);
  });
  let times = $returned;
  $effect(() => {
    if ($returned === times) return;
    times = $returned;
    untrack(() => {
      if (live || data === undefined) again();
    });
  });
</script>

{#if failed}
  <div class={data === undefined ? "" : "mb-5"}>
    <Message kind="problem" title={$_t("This page did not load")}>
      {$_t(
        "Your devices are not affected, they keep sending. Try again in a moment.",
      )}
      {#snippet actions()}
        <Button onclick={again}>{$_t("Try again")}</Button>
      {/snippet}
    </Message>
  </div>
{/if}
{#if data !== undefined}
  {@render children(data, again)}
{:else if !failed}
  <Panel>
    <p class="sr-only" role="status">{$_t("Loading")}</p>
    <div class="grid gap-5 py-2" aria-hidden="true">
      {#each [38, 62, 48, 55] as width (width)}
        <span
          class="block h-3.5 animate-pulse rounded-md bg-hairline"
          style="width:{width}%"
        ></span>
      {/each}
    </div>
  </Panel>
{/if}
