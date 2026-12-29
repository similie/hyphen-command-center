<script lang="ts">
  import { goto } from "$app/navigation";
  import { Button, Message } from "$components/ui";
  import { _t, preferences, returned, siteConfig } from "$lib";
  import type { Mark, WorldMap } from "$lib/fleet-map/world-map";
  import { around } from "$lib/fleet-map/view";
  import { wordsFor } from "$lib/highlights";
  import type { Fleet } from "$lib/open-fleet.svelte";
  import { isPlaced } from "$lib/places";
  import { TITLES } from "$lib/problems";
  import { isNight } from "$lib/theme";
  import { onMount, tick } from "svelte";
  import { locale } from "svelte-i18n";
  import { stateInWords } from "./words";
  /** The map, and the buttons to move it. */
  let { fleet, ready, covered }: {
    fleet: Fleet;
    /** The rest of the page is there, so what it covers is known. */
    ready: boolean;
    /** How much of each side is behind a panel, in pixels. */
    covered: () => { top: number; bottom: number; left: number; right: number };
  } = $props();

  let container: HTMLDivElement;
  let map = $state.raw<WorldMap>();
  let failed = $state(false);
  const language = $derived(($locale ?? "en").split("-")[0]);

  onMount(() => {
    let gone = false;
    const start = async () => {
      // Labels are drawn with the font of the app, so it has to be there first.
      const [{ WorldMap }] = await Promise.all([
        import("$lib/fleet-map/world-map"),
        document.fonts.load('500 24px "Geist"').catch(() => []),
      ]);
      if (gone) return;
      map = new WorldMap({
        container,
        source: $siteConfig.mapSource,
        night: $isNight,
        language,
        words: { "Map.Title": $_t("Map of the devices") },
        onpick: pick,
        onzoom: (zoom) => (fleet.zoom = zoom),
      });
    };
    start().catch((error) => {
      console.error("The map can't be drawn:", error);
      failed = true;
    });
    return () => {
      gone = true;
      map?.remove();
    };
  });

  const pick = (marks: Pick<Mark, "id" | "kind">[]) => {
    const devices = marks.filter(({ kind }) => kind === "device");
    if (!devices.length) return open(`site=${marks[0].id}`);
    // Clicking again goes on to the next one in the same place.
    const at = devices.findIndex(({ id }) => id === fleet.chosen?.id);
    open(`device=${devices[(at + 1) % devices.length].id}`);
  };
  const open = (query: string) =>
    goto(`/?${query}`, { noScroll: true, keepFocus: true });

  const marks = $derived(
    fleet.marks({
      reading: (reading) =>
        wordsFor(reading, $preferences.units, $locale ?? undefined).words(
          reading.value!,
        ),
      offline: (count) => $_t("{count} offline", { values: { count } }),
      attention: (count) =>
        $_t("{count, plural, one {# needs} other {# need}} a look", {
          values: { count },
        }),
      state: stateInWords,
      problem: (kind) => $_t(TITLES[kind]),
    }),
  );
  $effect(() => map?.show(marks));
  $effect(() => map?.dress($isNight, language));
  $effect(() => map?.paint(fleet.shownLayer));
  $effect(() => {
    if ($returned) map?.retry();
  });

  /** Where the map should be: a site, a device without one, or all of them. */
  const target = $derived(
    fleet.site?.id ?? (fleet.chosen && isPlaced(fleet.chosen) && fleet.chosen.id) ?? "",
  );
  const fit = (jump = false) => {
    const alone = !fleet.site && fleet.chosen;
    const box = around(alone ? [alone] : fleet.scope);
    if (box) map?.fly(box, covered(), jump);
  };
  let before: unknown;
  $effect(() => {
    if (!map || !ready || before === target) return;
    const first = before === undefined;
    before = target;
    // The headline of the new place can be longer or shorter.
    tick().then(() => fit(first));
  });
  let last: unknown;
  $effect(() => {
    const { chosen } = fleet;
    if (!map || !chosen || last === chosen.id) return;
    last = chosen.id;
    // The map is on its way already when this one is somewhere else.
    if (isPlaced(chosen)) tick().then(() => map?.nudge(chosen, covered()));
  });
</script>

<div bind:this={container} class="map absolute! inset-0" data-map></div>
{#if failed}
  <div
    class="absolute inset-x-4 top-1/2 z-[1] mx-auto max-w-md -translate-y-1/2"
  >
    <Message title={$_t("The map can't be drawn right now")}>
      {$_t(
        "Everything else on this page works. The graphics of your browser may have stopped for a moment. If trying again doesn't help, restart the browser, or see if WebGL is on in its settings.",
      )}
      {#snippet actions()}
        <!-- A browser that blocked the graphics allows them again on a new page. -->
        <Button onclick={() => location.reload()}>{$_t("Try again")}</Button>
      {/snippet}
    </Message>
  </div>
{:else}
  <div class="zoom">
    <button
      type="button"
      aria-label={$_t("Zoom in")}
      onclick={() => map?.zoomBy(1)}>+</button
    >
    <button
      type="button"
      aria-label={$_t("Zoom out")}
      onclick={() => map?.zoomBy(-1)}>−</button
    >
    <button
      type="button"
      title={$_t("Show everything here")}
      class="text-[13px]!"
      onclick={() => fit()}>{$_t("Fit")}</button
    >
  </div>
{/if}

<style>
  .zoom {
    position: absolute;
    z-index: 2;
    right: 16px;
    bottom: 40px;
    display: grid;
  }
  .zoom button {
    width: 44px;
    height: 44px;
    margin-top: -1px;
    border: 1px solid var(--color-hairline);
    background: var(--color-raised);
    font-size: 18px;
  }
  .zoom button:first-child {
    border-radius: 8px 8px 0 0;
  }
  .zoom button:last-child {
    border-radius: 0 0 8px 8px;
  }
  .zoom button:hover {
    border-color: var(--color-border-strong);
    z-index: 1;
  }
  .zoom button:focus-visible {
    z-index: 1;
  }
  @media (min-width: 1280px) {
    .zoom {
      right: 20px;
      bottom: 146px;
    }
  }
  /* Side by side, so the panel above them keeps its height. */
  @media (min-width: 1280px) and (max-height: 1000px) {
    .zoom {
      grid-auto-flow: column;
    }
    .zoom button {
      margin: 0 0 0 -1px;
    }
    .zoom button:first-child {
      border-radius: 8px 0 0 8px;
    }
    .zoom button:last-child {
      border-radius: 0 8px 8px 0;
    }
  }
  .map {
    background: var(--color-sea);
    font: inherit;
  }
  .map :global(.maplibregl-canvas:focus-visible) {
    outline: 2px solid var(--color-brand-text);
    outline-offset: -3px;
  }
  .map :global(.maplibregl-ctrl-attrib) {
    background: color-mix(in srgb, var(--color-raised) 80%, transparent);
    color: var(--color-muted);
    font: 400 12px/18px var(--font-sans);
    padding: 1px 6px;
  }
  .map :global(.maplibregl-ctrl-attrib a) {
    color: inherit;
  }
  @media (min-width: 1280px) {
    .map :global(.maplibregl-ctrl-bottom-right) {
      right: 352px;
      bottom: 132px;
    }
  }
</style>
