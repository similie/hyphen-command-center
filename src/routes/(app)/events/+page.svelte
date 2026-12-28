<script lang="ts">
  import { afterNavigate } from "$app/navigation";
  import { page } from "$app/state";
  import Loaded from "$components/fleet/Loaded.svelte";
  import ProblemPanel from "$components/problems/ProblemPanel.svelte";
  import ProblemRow from "$components/problems/ProblemRow.svelte";
  import ProblemRules from "$components/problems/ProblemRules.svelte";
  import { EmptyState, Message, Panel } from "$components/ui";
  import { Columns, Page } from "$layouts";
  import {
    _t,
    clock,
    DeviceModel,
    SiteModel,
    siteUser,
    type IDevice,
    type IDeviceProblem,
    type ISite,
  } from "$lib";
  import { tabsFor } from "$lib/navigation";
  import { Problems } from "$lib/open-problems.svelte";
  import { endedLately } from "$lib/problems";
  import { onMount, untrack } from "svelte";
  /** What stops devices from doing their job. The API finds it and ends it. */
  const problems = new Problems();
  let devices = $state.raw(new Map<string, IDevice>());
  let sites = $state.raw<ISite[]>([]);

  /** Only the devices in the list, because there can be thousands of others. */
  const readDevices = async () => {
    const missing = new Set(
      problems.list.map(({ device }) => device).filter((id) => !devices.has(id)),
    );
    if (!missing.size) return;
    const found = await new DeviceModel().some([...missing]);
    devices = new Map([
      ...devices,
      ...found.map((device) => [String(device.id), device] as const),
    ]);
  };
  const load = async () => {
    [sites] = await Promise.all([new SiteModel().all(), problems.load()]);
    await readDevices();
    return true;
  };
  onMount(problems.follow);
  $effect(() => {
    problems.list;
    if (!problems.loaded) return;
    untrack(readDevices).catch((error) =>
      console.error("Error reading a device with a problem:", error),
    );
  });

  const siteOf = ({ device }: IDeviceProblem) =>
    sites.find(({ id }) => id === devices.get(device)?.site);
  const ended = $derived(endedLately(problems.list, $clock));
  const asked = $derived(page.url.searchParams.get("problem"));
  const chosen = $derived(
    asked ? problems.list.find(({ id }) => id === asked) : problems.open[0],
  );

  const tabs = $derived(
    tabsFor("/events", $siteUser?.role).map(({ href, label }) => ({
      href,
      label:
        href === "/events" && problems.count
          ? `${$_t(label)} ${problems.count}`
          : $_t(label),
    })),
  );
  // On a phone the steps are below the list, also for a link in an email.
  let steps = $state<HTMLElement>();
  const showSteps = () => {
    if (asked && matchMedia("(max-width: 899.98px)").matches)
      steps?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  afterNavigate(showSteps);
  // The list was still on its way when the page opened.
  $effect(() => {
    if (steps) untrack(showSteps);
  });
</script>

{#snippet list(some: IDeviceProblem[])}
  <ul class="divide-y divide-hairline">
    {#each some as problem (problem.id)}
      <li>
        <ProblemRow
          {problem}
          device={devices.get(problem.device)}
          site={siteOf(problem)}
          chosen={problem.id === chosen?.id}
        />
      </li>
    {/each}
  </ul>
{/snippet}

<Page title={$_t("Events")} {tabs}>
  {#snippet lead()}
    {$_t(
      "What stops a device from doing its job. It is never about the values that a device measures.",
    )}
  {/snippet}
  <Loaded {load}>
    <Columns>
      {#snippet main()}
        <Panel title={$_t("Open")} flush>
          {#snippet aside()}
            <span class="text-[13px]/5 text-muted tabular-nums">{problems.count}</span>
          {/snippet}
          {#if problems.open.length}
            {@render list(problems.open)}
          {:else}
            <EmptyState
              title={$_t("No device problems")}
              text={$_t("Every device that ever connected is reporting and healthy.")}
            />
          {/if}
        </Panel>
        {#if ended.length}
          <Panel title={$_t("Closed in the last 24 hours")} flush>
            {@render list(ended)}
          </Panel>
        {/if}
      {/snippet}
      {#snippet side()}
        <div class="scroll-mt-20" bind:this={steps}>
          {#if chosen}
            {#key chosen.id}
              <ProblemPanel
                {problems}
                problem={chosen}
                device={devices.get(chosen.device)}
                site={siteOf(chosen)}
              />
            {/key}
          {:else if asked}
            <Message title={$_t("That problem is over")}>
              {$_t("It ended more than a day ago, or its device was deleted.")}
            </Message>
          {/if}
        </div>
        <ProblemRules />
      {/snippet}
    </Columns>
  </Loaded>
</Page>
