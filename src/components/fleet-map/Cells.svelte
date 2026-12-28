<script lang="ts">
  import { goto } from "$app/navigation";
  import { _t, type IDevice } from "$lib";
  import type { Fleet } from "$lib/open-fleet.svelte";
  import { stateInWords } from "./words";
  /** Every device as one small cell. The arrow keys go from one to the next. */
  let { fleet, devices }: { fleet: Fleet; devices: IDevice[] } = $props();

  const ONE_ROW = 40;
  let at = $state(0);
  const current = $derived(Math.min(at, devices.length - 1));
  const colours = {
    online: "before:bg-on",
    attention: "before:bg-warn",
    offline: "before:bg-offline",
    new: "before:bg-border-strong",
  };
  const move = (event: KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowRight: current + 1,
      ArrowDown: current + 1,
      ArrowLeft: current - 1,
      ArrowUp: current - 1,
      Home: 0,
      End: devices.length - 1,
    };
    const next = steps[event.key];
    if (next === undefined) return;
    event.preventDefault();
    at = Math.max(0, Math.min(devices.length - 1, next));
    const list = event.currentTarget as HTMLElement;
    list.querySelectorAll("button")[at]?.focus();
  };
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  role="group"
  aria-label={$_t("Devices")}
  class="grid gap-x-[3px] {devices.length > ONE_ROW
    ? 'grid-cols-[repeat(auto-fill,minmax(8px,1fr))]'
    : 'auto-cols-fr grid-flow-col'}"
  onkeydown={move}
>
  {#each devices as device, i (device.id)}
    {@const state = fleet.stateOf(device)}
    {@const name = `${device.name}, ${stateInWords(state)}`}
    <button
      type="button"
      tabindex={i === current ? 0 : -1}
      title={name}
      aria-label={name}
      aria-pressed={device === fleet.chosen}
      class="grid items-center before:rounded-[3px] before:content-[''] aria-pressed:before:outline-2 aria-pressed:before:outline-offset-1 aria-pressed:before:outline-ink {devices.length >
      ONE_ROW
        ? 'h-3.5 before:h-2'
        : 'h-7 before:h-2'} {colours[state]}"
      onclick={() => {
        at = i;
        goto(`/?device=${device.id}`, { noScroll: true, keepFocus: true });
      }}
    ></button>
  {/each}
</div>
