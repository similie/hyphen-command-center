<script lang="ts">
  import { clock } from "$lib/stores/clock";
  import { drawEarth, type World } from "$lib/earth";
  import { isNight, readTheme } from "$lib/theme";
  import { onMount } from "svelte";
  /** Day and night on Earth right now, behind the sign-in screens. */
  let canvas = $state<HTMLCanvasElement>();
  let world = $state.raw<World>();
  let resized = $state(0);

  onMount(() => {
    readTheme();
    import("$lib/earth/world.json").then(({ default: data }) => (world = data));
    const observer = new ResizeObserver(() => resized++);
    observer.observe(canvas!);
    return () => observer.disconnect();
  });
  $effect(() => {
    resized;
    if (canvas && world) drawEarth(canvas, world, $clock, $isNight);
  });
</script>

<canvas
  bind:this={canvas}
  aria-hidden="true"
  data-earth
  class="absolute inset-0 size-full bg-sea"
></canvas>
