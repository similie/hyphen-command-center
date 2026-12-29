<script lang="ts">
  import { page } from "$app/state";
  import FlowStudio from "$components/flows/FlowStudio.svelte";
  import { Button, EmptyState, Message } from "$components/ui";
  import {
    _t,
    ConnectionModel,
    DeviceModel,
    DeviceProfile,
    FlowModel,
    FlowVersionModel,
    HighlightModel,
    returned,
    SensorModel,
    SiteModel,
  } from "$lib";
  import { Studio } from "$lib/flows/studio.svelte";

  let studio = $state.raw<Studio>();
  let failed = $state(false);
  let gone = $state(false);
  let asked = 0;
  /** The address only says how the page starts. */
  let opened = false;

  const read = async (id: string) => {
    const byName = { name: "ASC" } as const;
    const connections = new ConnectionModel();
    const [flow, all, services, highlights, site, profile, sensor, device] =
      await Promise.all([
        new FlowModel().find({ id } as any).fetchOne(),
        connections.all(),
        connections.services(),
        new HighlightModel().find().sort(byName).fetch(),
        new SiteModel().find().sort(byName).fetch(),
        new DeviceProfile().find().sort(byName).fetch(),
        new SensorModel().find().sort(byName).fetch(),
        new DeviceModel().find().sort(byName).fetch(),
      ]);
    if (!flow) return undefined;
    const version = flow.version
      ? await new FlowVersionModel().find({ id: flow.version }).fetchOne()
      : undefined;
    const places = { site, profile, sensor, device };
    return new Studio(
      flow,
      { connections: all, services, highlights, places },
      version ?? undefined,
    );
  };
  const load = async (id: string) => {
    const mine = ++asked;
    failed = gone = false;
    try {
      const found = await read(id);
      if (mine !== asked) return;
      // The lists link to what runs, and a new one from a template can be tried.
      const view = page.url.searchParams.get("view");
      if (!opened && (view === "live" || view === "try")) found?.turnTo(view);
      opened = true;
      studio = found;
      gone = !found;
    } catch (error) {
      if (mine !== asked) return;
      console.error("Error loading a flow:", error);
      failed = true;
    }
  };
  const id = $derived(page.params.id!);
  $effect(() => {
    studio = undefined;
    opened = false;
    void load(id);
  });
  // Back after the connection was gone. What is drawn stays as it is.
  let times = $returned;
  $effect(() => {
    if ($returned === times) return;
    times = $returned;
    if (failed) void load(id);
  });
</script>

<svelte:head>
  <title>{studio?.flow.name ?? $_t("Flows")} · Hyphen</title>
</svelte:head>

{#if studio}
  {#key studio}<FlowStudio {studio} onagain={() => load(id)} />{/key}
{:else}
  <h1 class="sr-only">{$_t("Flow")}</h1>
  <div class="grid gap-5 p-5">
    {#if failed}
      <Message kind="problem" title={$_t("This page did not load")}>
        {$_t("Flows that run are not affected. Try again in a moment.")}
        {#snippet actions()}
          <Button onclick={() => load(id)}>{$_t("Try again")}</Button>
        {/snippet}
      </Message>
    {:else if gone}
      <EmptyState
        title={$_t("This flow is gone")}
        text={$_t("Somebody deleted it, or the address isn't right.")}
      >
        {#snippet actions()}
          <Button href="/admin/forwarders/flows">{$_t("All flows")}</Button>
        {/snippet}
      </EmptyState>
    {:else}
      <p class="text-muted" role="status">{$_t("Loading")}</p>
    {/if}
  </div>
{/if}
