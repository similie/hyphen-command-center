<script lang="ts">
  import { goto } from "$app/navigation";
  import { page as address } from "$app/state";
  import {
    _t,
    clock,
    DeviceModel,
    HighlightModel,
    returned,
    SensorModel,
    SiteModel,
    type IDevice,
    type IHighlight,
    type ISite,
    type LatestReading,
  } from "$lib";
  import {
    Pages,
    Button,
    DataTable,
    EmptyState,
    Message,
    Panel,
  } from "$components/ui";
  import {
    listed,
    NO_SITE,
    SHOWS,
    SORTS,
    withEvents,
    type Events,
  } from "$lib/device-list";
  import { followDevices } from "$lib/fleet";
  import { heardAt, stateAt, STEPS } from "$lib/fleet-map/replay";
  import { mainReading, readingsOf } from "$lib/highlights";
  import { Problems } from "$lib/open-problems.svelte";
  import { DeviceProfileStore } from "$lib/stores/deviceProfiles";
  import { onMount, untrack } from "svelte";
  import DevicesTableRow from "./DevicesTableRow.svelte";

  let {
    editable = true,
    count = $bindable(),
    sites = $bindable([]),
    oncreate,
  }: {
    editable?: boolean;
    /** How many devices there are, whatever the list shows. */
    count?: number;
    sites?: ISite[];
    oncreate?: () => void;
  } = $props();
  const LIMIT = 50;
  const USUAL_MINUTES = 15;
  let page = $state(1);
  let search = $state("");
  let loading = $state(true);
  let failed = $state(false);
  let latest = $state.raw<LatestReading[]>([]);
  let highlights = $state.raw<IHighlight[]>([]);
  let sensors = $state.raw(new Map<string, string>());
  const problems = new Problems();

  // ---------- what the address asks for, so that "back" and a link work
  const asked = (name: string) => address.url.searchParams.get(name) ?? "";
  const site = $derived(asked("site"));
  const show = $derived(asked("show"));
  const sort = $derived(asked("sort"));
  const ask = (name: string, value: string) => {
    const wanted = new URLSearchParams(address.url.searchParams);
    if (value) wanted.set(name, value);
    else wanted.delete(name);
    page = 1;
    goto(wanted.size ? `/devices?${wanted}` : "/devices", {
      keepFocus: true,
      noScroll: true,
      replaceState: true,
    });
  };

  // ---------- the list
  const minutes = $derived(
    new Map($DeviceProfileStore.map(({ id, offline }) => [id, offline])),
  );
  const troubled = $derived(new Set(problems.open.map(({ device }) => device)));
  const rows = $derived(
    latest.map((one) => {
      const { device } = one;
      const problem = troubled.has(String(device.id));
      const quiet = minutes.get(device.profile as any) || USUAL_MINUTES;
      const heard = heardAt(device, undefined, STEPS);
      return { one, device, problem, state: stateAt(heard, $clock, quiet, problem) };
    }),
  );
  const found = $derived(
    listed(
      rows,
      { search, site, show, sort },
      sites.map(({ id }) => id),
    ),
  );
  const pages = $derived(Math.max(1, Math.ceil(found.length / LIMIT)));
  const shown = $derived.by(() => {
    const at = Math.min(page, pages);
    return found.slice((at - 1) * LIMIT, at * LIMIT);
  });
  const chosen = $derived(!!(search.trim() || site || show));
  $effect(() => {
    if (!loading) count = latest.length;
  });

  // Answers can come back in another order than the questions.
  let last = 0;
  const load = async () => {
    const mine = ++last;
    // The list is still useful without them.
    problems
      .load()
      .catch((error) => console.error("Error reading the problems:", error));
    try {
      const [readings, places, meanings, kinds] = await Promise.all([
        new DeviceModel().latest(),
        new SiteModel().all(),
        new HighlightModel().all(),
        new SensorModel().find().fetch(),
      ]);
      if (mine !== last) return;
      latest = readings;
      sites = [...places].sort((a, b) => a.name.localeCompare(b.name));
      highlights = meanings;
      sensors = new Map(kinds.map(({ id, name }) => [String(id), name ?? ""]));
      failed = false;
    } catch (error) {
      if (mine !== last) return;
      console.error("Error loading devices:", error);
      failed = true;
    }
    loading = false;
  };
  const takeOver = (events: Events) => {
    const known = new Set(latest.map(({ device }) => String(device.id)));
    latest = withEvents(latest, events);
    // A device that was added since.
    if ([...events.keys()].some((id) => !known.has(id))) load();
  };
  onMount(() => {
    load();
    const stops = [followDevices(takeOver), problems.follow()];
    return () => stops.forEach((stop) => stop());
  });
  let times = $returned;
  $effect(() => {
    if ($returned === times) return;
    times = $returned;
    untrack(load);
  });

  const onRemove = ({ id }: IDevice) => {
    latest = latest.filter(({ device }) => device.id !== id);
  };

  const siteOf = (device: IDevice) =>
    sites.find(({ id }) => id === device.site)?.name;
  const sensorsOf = (one: LatestReading) => [
    ...new Set(
      one.sensors.map(({ sensor }) => sensors.get(sensor) ?? "").filter(Boolean),
    ),
  ];
  const mainOf = (one: LatestReading) =>
    one.message
      ? mainReading(
          readingsOf(one, highlights, one.message.content),
          one.device.meta?.mainReading,
        )
      : undefined;

  const columns = $derived(
    ["Name", "Status", "Site", "Sensors", "Main reading", "Last heard"]
      .map((name) => $_t(name))
      .concat(editable ? [""] : []),
  );
</script>

<div class="grid gap-5">
  {#if count !== 0}
    <div class="flex flex-wrap items-center gap-3">
      <input
        type="search"
        class="control min-w-0 flex-[1_1_240px]"
        aria-label={$_t("Search devices")}
        placeholder={$_t("Search by name, identity or notes")}
        bind:value={search}
        oninput={() => (page = 1)}
      />
      {#if sites.length}
        <select
          class="control max-w-full min-[481px]:w-auto! min-[481px]:pr-9!"
          aria-label={$_t("Site")}
          value={site}
          onchange={(event) => ask("site", event.currentTarget.value)}
        >
          <option value="">{$_t("All sites")}</option>
          {#each sites as { id, name } (id)}
            <option value={id}>{name}</option>
          {/each}
          <option value={NO_SITE}>{$_t("No site")}</option>
        </select>
      {/if}
      <div
        role="group"
        aria-label={$_t("Filter by status")}
        class="flex max-w-full overflow-hidden rounded-lg border border-hairline bg-raised max-[480px]:w-full"
      >
        {#each SHOWS as { value, label } (value)}
          <button
            type="button"
            aria-pressed={show === value}
            class="min-h-11 flex-auto border-l border-hairline px-2 text-[13px]/5 font-medium whitespace-nowrap first:border-l-0 hover:bg-tint focus-visible:-outline-offset-2 aria-pressed:bg-ink aria-pressed:text-ground min-[480px]:px-3"
            onclick={() => ask("show", value)}
            >{$_t(label)}{#if value === "problems" && troubled.size}<span
                class="ml-1.5 tabular-nums">{troubled.size}</span
              >{/if}</button
          >
        {/each}
      </div>
      <select
        class="control min-[481px]:w-auto! min-[481px]:pr-9!"
        aria-label={$_t("Sort devices")}
        value={sort}
        onchange={(event) => ask("sort", event.currentTarget.value)}
      >
        {#each SORTS as { value, label } (value)}
          <option {value}>{$_t(label)}</option>
        {/each}
      </select>
    </div>
  {/if}

  {#if failed}
    <Message kind="problem" title={$_t("The list did not load")}>
      {$_t(
        "Your devices are not affected, they keep sending. Try again in a moment.",
      )}
      {#snippet actions()}
        <Button onclick={load}>{$_t("Try again")}</Button>
      {/snippet}
    </Message>
  {/if}

  {#if !failed || latest.length}
    <Panel flush>
      {#if !loading && !found.length}
        {#if latest.length && show === "problems" && !search.trim() && !site}
          <EmptyState
            title={$_t("No device problems")}
            text={$_t("Every device that ever connected is reporting and healthy.")}
          />
        {:else if latest.length && chosen}
          <EmptyState
            title={$_t("No device matches that")}
            text={$_t(
              "Look for part of a name, an identity or a note, or show every site and status.",
            )}
          />
        {:else}
          <EmptyState
            title={$_t("No devices yet")}
            text={$_t(
              "Create one, add its sensors, then flash the board. It reports here as soon as it connects.",
            )}
          >
            {#snippet actions()}
              {#if editable && oncreate}
                <Button kind="main" onclick={oncreate}
                  >{$_t("Create a device")}</Button
                >
              {/if}
            {/snippet}
          </EmptyState>
        {/if}
      {:else}
        <DataTable
          caption={$_t("Devices")}
          {columns}
          loading={loading ? $_t("Loading devices") : ""}
          retry={load}
        >
          {#each shown as { one, device } (device.id)}
            <DevicesTableRow
              {editable}
              {device}
              {onRemove}
              problems={problems.of(device.id)}
              site={siteOf(device)}
              sensors={sensorsOf(one)}
              main={mainOf(one)}
            />
          {/each}
        </DataTable>
      {/if}
    </Panel>
  {/if}

  <Pages count={found.length} limit={LIMIT} bind:page onchange={() => {}} />
</div>
