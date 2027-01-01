<script lang="ts">
  import type { Range } from "$lib/history";
  import type { ComponentProps } from "svelte";
  import Look, { type Looked } from "./Look.svelte";
  import RangeBar from "./RangeBar.svelte";
  /** One reading over a day, a week, a month or a year, and everything before. */
  let props: Omit<ComponentProps<typeof Look>, "range" | "on" | "busy" | "onlook"> =
    $props();
  const id = $props.id();

  // Another reading keeps the days that somebody is looking at.
  let range = $state<Range>("day");
  let on = $state<string>();
  let around = $state.raw<Looked>();
  let busy = $state(true);
</script>

<RangeBar bind:range bind:on {around} {busy} controls={id} />
<div {id} class="mt-4">
  <Look {...props} {range} {on} bind:busy onlook={(history) => (around = history)} />
</div>
