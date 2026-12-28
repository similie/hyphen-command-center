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
      const [found, total] = await Promise.all([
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
      if (mine !== asked) return;
      devices = found;
      matches = total;
      if (!search.trim()) count = total;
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

  const columns = $derived(
    ["Name", "Status", "Identity", "Last heard"]
      .map((name) => $_t(name))
      .concat(editable ? [""] : []),
  );
</script>

<div class="grid gap-5">
  {#if count !== 0}
    <input
      type="search"
      class="control max-w-xl"
      aria-label={$_t("Search devices")}
      placeholder={$_t("Search by name, identity or notes")}
      bind:value={search}
      oninput={searched}
    />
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
            <DevicesTableRow {editable} {device} {onRemove} />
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
