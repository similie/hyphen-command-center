<script lang="ts">
  import { _t } from "$lib/i18n";
  import type { Snippet } from "svelte";
  import { CloseOutline } from "flowbite-svelte-icons";

  /** The browser's own dialog: it keeps the keyboard inside, and Escape closes it. */
  let {
    open = $bindable(false),
    title,
    side = false,
    wide = false,
    keep = false,
    children,
    footer,
    onclose,
  }: {
    open?: boolean;
    title: string;
    /** A drawer from the right edge. */
    side?: boolean;
    wide?: boolean;
    /** A click outside doesn't close it, for forms someone is filling in. */
    keep?: boolean;
    children: Snippet;
    footer?: Snippet;
    onclose?: () => void;
  } = $props();

  const id = $props.id();
  let element = $state<HTMLDialogElement>();

  $effect(() => {
    if (!element) return;
    if (open && !element.open) {
      element.showModal();
      // The first field, or else the first answer, instead of the close button.
      const first = (inside: string, what: string) =>
        element?.querySelector<HTMLElement>(`${inside} :is(${what})`);
      const start =
        first(
          "[data-scroll]",
          "input:not([type=hidden], :disabled), select:not(:disabled), textarea:not(:disabled)",
        ) ?? first("[data-answers]", "button:not(:disabled)");
      start?.focus();
    }
    if (!open && element.open) element.close();
  });

  // A next step can replace the button somebody just pressed. Then the keyboard stays here.
  $effect(() => {
    if (!open || !element) return;
    const steps = new MutationObserver(() => {
      if (element?.open && document.activeElement === document.body)
        element.focus();
    });
    steps.observe(element, { childList: true, subtree: true });
    return () => steps.disconnect();
  });

  const closed = () => {
    if (!open) return;
    open = false;
    onclose?.();
  };
  const outside = (event: MouseEvent) => {
    if (keep || event.target !== element) return;
    const box = element.getBoundingClientRect();
    const inside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom;
    if (!inside) element.close();
  };

  const place = $derived(
    side
      ? `my-0 mr-0 ml-auto h-dvh max-h-none rounded-none border-y-0 border-r-0 ${wide ? "w-[min(760px,100vw)]" : "w-[min(520px,100vw)]"}`
      : `m-auto max-h-[calc(100dvh-32px)] rounded-xl ${wide ? "w-[min(760px,calc(100vw-32px))]" : "w-[min(520px,calc(100vw-32px))]"}`,
  );
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={element}
  aria-labelledby={id}
  tabindex="-1"
  class="max-w-none outline-none flex-col border border-border-strong bg-raised p-0 text-left whitespace-normal text-ink open:flex {place}"
  onclose={(event) => event.target === element && closed()}
  onclick={outside}
>
  {#if open}
    <div
      class="flex flex-none items-center justify-between gap-3 border-b border-hairline py-2 pr-2 pl-5"
    >
      <h2 {id}>{title}</h2>
      <button
        type="button"
        class="grid size-11 flex-none place-items-center rounded-lg text-muted hover:text-ink"
        aria-label={$_t("Close")}
        onclick={() => element?.close()}
      >
        <CloseOutline class="size-5" />
      </button>
    </div>
    <!-- Not flex-1: Safari then gives a dialog without a height of its own nothing to show. -->
    <div class="min-h-0 flex-auto overflow-y-auto p-5" data-scroll>
      {@render children()}
    </div>
    {#if footer}
      <div
        data-answers
        class="flex flex-none flex-wrap justify-end gap-2.5 border-t border-hairline px-5 py-3.5"
      >
        {@render footer()}
      </div>
    {/if}
  {/if}
</dialog>
