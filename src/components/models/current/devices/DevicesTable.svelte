<script lang="ts">
  import {
    Debounce,
    DeviceModel,
    type FireHoseEvent,
    type IDevice,
    LocalSocket,
    returned,
    type SocketMessage,
    _t,
  } from "$lib";
  import PaginationControls from "$components/input/PaginationControls.svelte";
  import {
    Button,
    DataTable,
    EmptyState,
    Message,
    Panel,
  } from "$components/ui";
  import { onDestroy, onMount, untrack } from "svelte";
  import { page as address } from "$app/state";
  import { goto } from "$app/navigation";
  import { Problems } from "$lib/open-problems.svelte";
  import DevicesTableRow from "./DevicesTableRow.svelte";

  let {
    editable = true,
    count = $bindable(),
    oncreate,
  }: {
    editable?: boolean;
    /** How many devices there are, without a search. */
    count?: number;
    oncreate?: () => void;
  } = $props();
  const limit = 50;
  let page = $state(1);
  let matches = $state(0);
  let search = $state("");
  let loading = $state(true);
  let failed = $state(false);
  let devices = $state<IDevice[]>([]);
  const api = new DeviceModel();
  const problems = new Problems();
  /** Only the devices that have a problem now. */
  const troubled = $derived(address.url.searchParams.has("problems"));

  /** There are never many of these, so the page searches in them itself. */
  const findTroubled = async () => {
    await problems.load();
    const ids = [...new Set(problems.open.map(({ device }) => device))];
    const words = search.trim().toLowerCase();
    const all = (await api.some(ids))
      .filter(({ name, notes, identity }) =>
        [name, notes, identity].some((text) =>
          (text ?? "").toLowerCase().includes(words),
        ),
      )
      .sort((a, b) => ids.indexOf(String(a.id)) - ids.indexOf(String(b.id)));
    return [all.slice((page - 1) * limit, page * limit), all.length] as const;
  };
  const findAll = () =>
    Promise.all([
      api
        .find(query())
        .sort({
          lastTouched: { direction: "DESC", nulls: "LAST" },
          name: "ASC",
        })
        .limit(limit)
        .skip((page - 1) * limit)
        .fetch(),
      api.count(query()),
    ]);

  const query = () => {
    const contains = search.trim();
    return contains
      ? {
          or: [
            { name: { contains } },
            { notes: { contains } },
            { identity: { contains } },
          ],
        }
      : undefined;
  };

  // Answers can come back in another order than the questions.
  let asked = 0;
  const load = async () => {
    const mine = ++asked;
    try {
      const [found, total] = await (troubled ? findTroubled() : findAll());
      if (mine !== asked) return;
      devices = found;
      matches = total;
      if (!search.trim() && !troubled) count = total;
      failed = false;
    } catch (error) {
      if (mine !== asked) return;
      console.error("Error loading devices:", error);
      failed = true;
    }
    loading = false;
  };
  const startAgain = () => {
    page = 1;
    return load();
  };
  const searched = new Debounce().bounce(startAgain, 300);

  const devicesUpdated = (data: SocketMessage<FireHoseEvent>) => {
    const update = data?.device;
    if (!update) return;
    const index = devices.findIndex((device) => device.id === update.id);
    if (index !== -1) devices[index] = { ...devices[index], ...update };
  };

  onMount(() => {
    load();
    LocalSocket.instance.listen("devices", devicesUpdated);
    // The list is still useful without them.
    if (!troubled) {
      problems
        .load()
        .catch((error) => console.error("Error reading the problems:", error));
    }
    return problems.follow();
  });
  let only = untrack(() => troubled);
  $effect(() => {
    if (troubled === only) return;
    only = troubled;
    loading = true;
    untrack(startAgain);
  });
  // One more or one less, and the list isn't right any more.
  let known = 0;
  $effect(() => {
    const { count } = problems;
    if (count === known) return;
    known = count;
    if (untrack(() => troubled && !loading)) untrack(load);
  });
  let times = $returned;
  $effect(() => {
    if ($returned === times) return;
    times = $returned;
    untrack(load);
  });
  onDestroy(() => LocalSocket.instance.forget("devices", devicesUpdated));

  const onRemove = (device: IDevice) => {
    devices = devices.filter((d) => d.id !== device.id);
    matches = Math.max(0, matches - 1);
    if (count) count -= 1;
  };

  const needing = $derived(new Set(problems.open.map(({ device }) => device)).size);
  const columns = $derived(
    ["Name", "Status", "Identity", "Last heard"]
      .map((name) => $_t(name))
      .concat(editable ? [""] : []),
  );
</script>

<div class="grid gap-5">
  {#if count !== 0}
    <div class="flex flex-wrap items-center gap-3">
      <input
        type="search"
        class="control max-w-xl min-w-0 flex-1 basis-64"
        aria-label={$_t("Search devices")}
        placeholder={$_t("Search by name, identity or notes")}
        bind:value={search}
        oninput={searched}
      />
      <button
        type="button"
        aria-pressed={troubled}
        class="flex min-h-11 items-center gap-2 rounded-full border border-hairline bg-raised px-4 text-sm font-medium whitespace-nowrap hover:border-border-strong aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-ground"
        onclick={() =>
          goto(troubled ? "/devices" : "/devices?problems", {
            keepFocus: true,
            noScroll: true,
          })}
        >{$_t("Needs a look")}{#if needing}<span class="tabular-nums">{needing}</span
          >{/if}</button
      >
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

  {#if !failed || devices.length}
    <Panel flush>
      {#if !loading && !devices.length}
        {#if search.trim()}
          <EmptyState
            title={$_t("No device matches that")}
            text={$_t("Look for part of a name, an identity or a note.")}
          />
        {:else if troubled}
          <EmptyState
            title={$_t("No device problems")}
            text={$_t("Every device that ever connected is reporting and healthy.")}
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
          {#each devices as device (device.id)}
            <DevicesTableRow
              {editable}
              {device}
              {onRemove}
              problems={problems.of(device.id)}
            />
          {/each}
        </DataTable>
      {/if}
    </Panel>
  {/if}

  <PaginationControls
    count={matches}
    {limit}
    bind:currentPage={page}
    onChange={load}
  />
</div>
