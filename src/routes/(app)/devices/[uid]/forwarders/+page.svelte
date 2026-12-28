<script lang="ts">
  import ForwarderForm from "$components/forwarders/ForwarderForm.svelte";
  import ForwarderRow from "$components/forwarders/ForwarderRow.svelte";
  import LastReply from "$components/forwarders/LastReply.svelte";
  import Loaded from "$components/fleet/Loaded.svelte";
  import { Button, Panel } from "$components/ui";
  import { Columns } from "$layouts";
  import {
    _t,
    ForwarderTemplatesModel,
    ForwardMapModel,
    siteUser,
    UserRoles,
    type IForwarders,
  } from "$lib";
  import { forDevice, scopeOf } from "$lib/forwarders";
  import { openDevice } from "$lib/open-device.svelte";
  import { scopeWords } from "$lib/words";
  const open = openDevice();

  const load = async () => {
    const [templates, maps] = await Promise.all([
      new ForwarderTemplatesModel().find().sort({ name: "ASC" }).fetch(),
      new ForwardMapModel().find().fetch(),
    ]);
    return { templates, maps };
  };
  const mine = $derived(
    forDevice(
      open.forwarders,
      open.device,
      open.sensors.map(({ sensor }) => sensor),
    ),
  );
  const all = $derived([...mine.own, ...mine.others]);
  const fleet = $derived(
    ($siteUser?.role ?? UserRoles.BLOCKED) >= UserRoles.USER_MANAGER,
  );
  const wordsFor = (forwarder: IForwarders) =>
    scopeWords(
      scopeOf(forwarder, {
        site: open.sites,
        sensor: open.library,
        device: [open.device],
      }),
    );
  /** "new", or the one to change. */
  let editing = $state.raw<IForwarders | "new">();
</script>

<Loaded {load} live={false}>
  {#snippet children({ templates, maps })}
    <Columns>
      {#snippet main()}
        <Panel title={$_t("Sending from this device")} flush>
          {#if all.length}
            <ul class="divide-y divide-hairline">
              {#each mine.own as forwarder (forwarder.id)}
                <ForwarderRow
                  {forwarder}
                  {templates}
                  {maps}
                  scope={$_t("Only on this device")}
                  onconfigure={() => (editing = forwarder)}
                  onchanged={open.loadForwarders}
                />
              {/each}
              {#each mine.others as forwarder (forwarder.id)}
                <ForwarderRow
                  {forwarder}
                  {templates}
                  {maps}
                  scope={$_t("From the fleet: {scope}", {
                    values: { scope: wordsFor(forwarder) },
                  })}
                  href={fleet
                    ? `/admin/forwarders?open=${forwarder.id}`
                    : undefined}
                />
              {/each}
            </ul>
          {:else}
            <p class="px-3.5 py-4 text-muted">
              {$_t("Nothing is forwarded from this device.")}
            </p>
          {/if}
        </Panel>
      {/snippet}
      {#snippet side()}
        <Panel title={$_t("Add a forwarder")}>
          <p>
            {$_t(
              "Send the data of this device somewhere only it needs to go. Forwarders of the fleet keep running next to it.",
            )}
          </p>
          <Button kind="main" class="mt-3.5" onclick={() => (editing = "new")}
            >{$_t("Add to this device")}</Button
          >
        </Panel>
        <LastReply forwarders={all} />
      {/snippet}
    </Columns>
    {#if editing}
      <ForwarderForm
        forwarder={editing === "new" ? undefined : editing}
        device={open.device}
        {templates}
        onsaved={open.loadForwarders}
        onclose={() => (editing = undefined)}
      />
    {/if}
  {/snippet}
</Loaded>
