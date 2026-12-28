<script lang="ts">
  import { ToastModels, ToastType, _t, type IToast } from "$lib";
  import { CloseOutline } from "flowbite-svelte-icons";
  import { tick } from "svelte";

  let box = $state<HTMLElement>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const dismiss = (toast: IToast) => {
    clearTimeout(timers.get(String(toast.id)));
    timers.delete(String(toast.id));
    ToastModels.update((toasts) => toasts.filter(({ id }) => id !== toast.id));
  };

  $effect(() => {
    const toasts = $ToastModels;
    for (const toast of toasts) {
      const id = String(toast.id);
      if (timers.has(id)) continue;
      timers.set(
        id,
        setTimeout(() => dismiss(toast), toast.duration || 5000),
      );
    }
    // Shown again each time, so a message is above a dialog that opened later.
    tick().then(() => {
      if (box?.matches(":popover-open")) box.hidePopover();
      if (toasts.length) box?.showPopover();
    });
  });
</script>

<div
  bind:this={box}
  popover="manual"
  class="inset-auto bottom-6 left-1/2 m-0 w-[min(440px,calc(100vw-32px))] -translate-x-1/2 gap-2 overflow-visible bg-transparent p-0 text-ink open:grid"
>
  {#each $ToastModels as toast (toast.id)}
    {@const problem = toast.type === ToastType.Error}
    <div
      role={problem ? "alert" : "status"}
      class="flex items-center gap-3 rounded-lg border border-l-2 border-border-strong bg-raised py-1 pr-1 pl-4 text-sm {problem
        ? 'border-l-offline'
        : toast.type === ToastType.Warning
          ? 'border-l-warn'
          : 'border-l-on'}"
    >
      <p class="flex-1 py-2">{$_t(toast.message)}</p>
      <button
        type="button"
        class="grid size-10 flex-none place-items-center rounded-lg text-muted hover:text-ink"
        aria-label={$_t("Close")}
        onclick={() => dismiss(toast)}><CloseOutline class="size-4" /></button
      >
    </div>
  {/each}
</div>
