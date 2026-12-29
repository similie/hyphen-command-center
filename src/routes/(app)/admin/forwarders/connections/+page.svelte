<script lang="ts">
  import RecordList from "$components/fleet/RecordList.svelte";
  import ConnectionForm from "$components/flows/ConnectionForm.svelte";
  import { Button } from "$components/ui";
  import { _t, ConnectionModel, FlowModel, type IConnection } from "$lib";
  import { flowsWith, runningOf } from "$lib/flows/running";
  import { hostOf, serviceOf, SIGN_IN_WORDS } from "$lib/flows/services";

  const load = async () => {
    const api = new ConnectionModel();
    const [records, services, flows] = await Promise.all([
      api.all(),
      api.services(),
      new FlowModel().find().sort({ name: "ASC" }).fetch(),
    ]);
    return { records, services, flows, running: await runningOf(flows) };
  };
  let creating = $state(false);
  let chosen = $state.raw<IConnection>();
  const close = () => {
    creating = false;
    chosen = undefined;
  };
</script>

<RecordList
  title={$_t("Connections")}
  lead={$_t(
    "The other systems that flows send to or ask. How Hyphen signs in there is kept encrypted, and nobody can read it again.",
  )}
  create={{ label: $_t("Create a connection"), onclick: () => (creating = true) }}
  {load}
  empty={{
    title: $_t("No connections yet"),
    text: $_t("Make one here, or while you draw a flow. Every flow can use it."),
  }}
>
  {#snippet row(connection, { services, flows, running })}
    {@const service = serviceOf(services, connection)}
    {@const host = hostOf(service, connection)}
    {@const using = flowsWith(connection.id, flows, running)}
    <li class="item">
      <div class="min-w-0">
        <h2>{connection.name}</h2>
        <p class="text-[13px]/5 text-muted">
          {service
            ? $_t(service.title)
            : $_t("Its service \"{name}\" is not on this server any more", {
                values: { name: connection.service },
              })}{#if host}{" · "}<code class="break-all">{host}</code>{/if}
        </p>
        <p class="mt-1 text-[13px]/5 text-muted">
          {$_t(SIGN_IN_WORDS[connection.signIn])} ·
          {using.length
            ? $_t("Used by {flows}", {
                values: { flows: using.map(({ name }) => name).join(", ") },
              })
            : $_t("No flow uses it")}
        </p>
      </div>
      <Button onclick={() => (chosen = connection)}
        >{$_t("Configure")}<span class="sr-only">&nbsp;{connection.name}</span
        ></Button
      >
    </li>
  {/snippet}
  {#snippet below({ services, flows, running }, again)}
    {#if creating || chosen}
      {#key chosen?.id}
        <ConnectionForm
          {services}
          connection={chosen}
          uses={chosen
            ? flowsWith(chosen.id, flows, running).map(({ name }) => name)
            : []}
          onsaved={again}
          onremoved={chosen && again}
          onclose={close}
        />
      {/key}
    {/if}
  {/snippet}
</RecordList>
