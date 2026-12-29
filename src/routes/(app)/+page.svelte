<script lang="ts">
  import { afterNavigate } from "$app/navigation";
  import { page } from "$app/state";
  import NewDevice from "$components/device/NewDevice.svelte";
  import DeviceCard from "$components/fleet-map/DeviceCard.svelte";
  import FleetMap from "$components/fleet-map/FleetMap.svelte";
  import Headline from "$components/fleet-map/Headline.svelte";
  import Health from "$components/fleet-map/Health.svelte";
  import ReplayBar from "$components/fleet-map/ReplayBar.svelte";
  import SiteList from "$components/fleet-map/SiteList.svelte";
  import GetStarted from "$components/models/current/devices/GetStarted.svelte";
  import { Button, EmptyState, Message, Panel } from "$components/ui";
  import {
    _t,
    clock,
    fleetCount,
    preferences,
    returned,
    siteUser,
    UserRoles,
  } from "$lib";
  import { Fleet } from "$lib/open-fleet.svelte";
  import { zoneFor } from "$lib/time-zones";
  import { onMount, untrack } from "svelte";

  /** Older than this, and the replay is read again. */
  const OLD = 10 * 60_000;
  const fleet = new Fleet(() => page.url.searchParams);
  const editable = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.MANAGER,
  );
  let loaded = $state(false);
  let failed = $state(false);
  let creating = $state(false);

  const load = async () => {
    try {
      await fleet.load();
      loaded = true;
      failed = false;
    } catch (error) {
      console.error("Error loading the fleet:", error);
      failed = true;
    }
  };
  onMount(() => {
    load();
    return fleet.follow();
  });
  let times = $returned;
  $effect(() => {
    if ($returned === times) return;
    times = $returned;
    untrack(load);
  });
  $effect(() => {
    const read = fleet.replay?.moments.at(-1);
    if (!read || !fleet.isNow || document.hidden) return;
    if ($clock - read > OLD) untrack(fleet.loadReplay);
  });
  $effect(() => fleet.fetchNeeds());
  // The top of the page says the same as the panels, also between its own looks.
  $effect(() => {
    if (loaded) fleetCount.set(fleet.countNow);
  });

  const zone = $derived(zoneFor(fleet.site?.timezone, $preferences.times));
  const title = $derived.by(() => {
    if (!loaded) return "";
    const [first] = fleet.devices;
    if (!first) return $_t("Ready for your first device");
    if (!fleet.started)
      return $_t("Waiting for {name}", { values: { name: first.name } });
    const { text, values } = fleet.headline.title;
    return $_t(text, { values });
  });

  let say: HTMLElement;
  let side = $state<HTMLElement>();
  const WIDE = "(min-width: 1280px)";
  /** Behind the panels, and room for a label to the right of the last device. */
  const covered = () => {
    // The line about the layer comes and goes. The map stays where it is.
    const top = say.offsetTop + say.offsetHeight + (fleet.layer ? 40 : 66);
    if (matchMedia(WIDE).matches)
      return { top, left: 446, right: 530, bottom: 190 };
    if (say.offsetWidth > 700) return { top, left: 60, right: 190, bottom: 48 };
    return { top, left: 40, right: fleet.chosen ? 150 : 84, bottom: 48 };
  };
  // On a phone the details of a device are below the map.
  afterNavigate(({ to, type }) => {
    if (type !== "goto" || matchMedia(WIDE).matches) return;
    if (to?.url.searchParams.has("device"))
      side?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
</script>

<svelte:head><title>{$_t("Fleet")} · Hyphen</title></svelte:head>
<svelte:window onpagehide={fleet.backToNow} />

<h1 class="sr-only">{$_t("Fleet")}</h1>
<div class="fleet">
  <div class="stage">
    <FleetMap {fleet} ready={loaded} {covered} />
    <div class="say" bind:this={say}>
      {#if fleet.sites.length}
        <nav
          aria-label={$_t("Sites")}
          class="pointer-events-auto mb-4 flex w-fit max-w-full gap-1.5 overflow-x-auto p-0.5 [scrollbar-width:none]"
        >
          {#each [undefined, ...fleet.sites] as site (site?.id ?? "")}
            {@const here = site
              ? site === fleet.site
              : !fleet.site && !fleet.chosen}
            <a
              href={site ? `/?site=${site.id}` : "/"}
              data-sveltekit-noscroll
              data-sveltekit-keepfocus
              aria-current={here ? "true" : undefined}
              class="flex min-h-10 flex-none items-center rounded-full border px-3.5 text-sm font-medium whitespace-nowrap no-underline {here
                ? 'border-ink bg-ink text-ground'
                : 'border-hairline bg-raised text-ink hover:border-border-strong'}"
              >{site?.name ?? $_t("All sites")}</a
            >
          {/each}
        </nav>
      {/if}
      {#if failed && !loaded}
        <div class="pointer-events-auto max-w-lg">
          <Message kind="problem" title={$_t("The fleet did not load")}>
            {$_t(
              "Your devices are not affected, they keep sending. Try again in a moment.",
            )}
            {#snippet actions()}
              <Button onclick={load}>{$_t("Try again")}</Button>
            {/snippet}
          </Message>
        </div>
      {:else if loaded}
        <Headline {fleet} {zone} {title} />
      {:else}
        <p class="sr-only" role="status">{$_t("Loading")}</p>
      {/if}
    </div>
  </div>

  {#if loaded}
    {#if fleet.started}
      <div class="replay"><ReplayBar {fleet} {zone} {title} /></div>
    {/if}
    <div class="side" bind:this={side}>
      {#if !fleet.started}
        {#if editable}
          <GetStarted
            device={fleet.devices[0]}
            sensors={fleet.latest[0]?.sensors.length ?? 0}
            oncreate={() => (creating = true)}
          />
        {:else}
          <Panel flush>
            <EmptyState
              title={$_t("No devices yet")}
              text={$_t("They appear here as soon as the first one reports.")}
            />
          </Panel>
        {/if}
      {:else if fleet.chosen}
        {#key fleet.chosen.id}
          <DeviceCard {fleet} device={fleet.chosen} />
        {/key}
      {:else}
        <SiteList {fleet} />
      {/if}
    </div>
    {#if fleet.started}
      <div class="health"><Health {fleet} /></div>
    {/if}
  {/if}
</div>

<NewDevice bind:open={creating} />

<style>
  .fleet {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 14px;
    padding: 0 16px 20px;
  }
  .stage {
    position: relative;
    height: 520px;
    margin: 0 -16px;
  }
  .say {
    position: absolute;
    z-index: 2;
    inset: 14px 16px auto;
    pointer-events: none;
  }
  @media (min-width: 760px) and (max-width: 1279.98px) {
    .fleet {
      display: grid;
      grid-template-rows: auto auto 1fr;
      grid-template-columns: 1fr 1fr;
      align-items: start;
    }
    .stage,
    .replay {
      grid-column: 1 / -1;
    }
  }
  @media (min-width: 1280px) {
    .fleet {
      position: relative;
      display: block;
      min-height: 780px;
      padding: 0;
    }
    .stage {
      position: absolute;
      inset: 0;
      height: auto;
      margin: 0;
    }
    .say {
      inset: 20px 352px auto 398px;
    }
    .side,
    .health,
    .replay {
      position: absolute;
      z-index: 2;
    }
    .side,
    .health {
      top: 20px;
      max-height: calc(100% - 166px);
      overflow-y: auto;
      border-radius: 12px;
      scrollbar-width: thin;
      scrollbar-color: var(--color-border-strong) transparent;
    }
    .side {
      right: 20px;
      width: 312px;
      /* The zoom buttons are below it. */
      max-height: calc(100% - 311px);
    }
    @media (max-height: 1000px) {
      .side {
        max-height: calc(100% - 224px);
      }
    }
    .health {
      left: 20px;
      width: 338px;
    }
    .replay {
      right: 20px;
      bottom: 20px;
      left: 20px;
    }
  }
</style>
