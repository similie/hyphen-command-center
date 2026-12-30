<script lang="ts">
  import { page } from "$app/state";
  import { DestroyModelModal, Toast } from "$components";
  import ConnectAgent from "$components/agents/ConnectAgent.svelte";
  import RecordList from "$components/fleet/RecordList.svelte";
  import { Button, Status } from "$components/ui";
  import {
    _t,
    AgentApi,
    clock,
    requestProblem,
    RequestError,
    SiteModel,
    t,
    UserRoles,
    type ISite,
    type ListedAgent,
  } from "$lib";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** Who else looks at the fleet: agents such as Claude, each with a key. */
  let connecting = $state(false);
  let asking = $state(false);
  let ending = $state.raw<ListedAgent>();

  const load = async () => {
    const [agents, sites] = await Promise.all([
      new AgentApi().all(),
      new SiteModel().all(),
    ]);
    return { records: agents.map((agent) => ({ ...agent, id: agent.uid })), sites };
  };
  const mine = ({ person }: ListedAgent) =>
    person.uid === page.data.session?.user?.uid;
  const day = (at: string) =>
    new Date(at).toLocaleDateString($locale ?? undefined, { dateStyle: "medium" });
  const ranOut = ({ expiresAt }: ListedAgent) =>
    !!expiresAt && Date.parse(expiresAt) <= $clock;
  const looksAt = ({ sites: some }: ListedAgent, sites: ISite[]) => {
    if (!some) return $_t("Looks at the whole fleet");
    const names = some.map(
      (id) =>
        sites.find((site) => site.id === id)?.name ?? $_t("a site that was deleted"),
    );
    return $_t("Looks at {sites}", {
      values: { sites: new Intl.ListFormat($locale ?? undefined).format(names) },
    });
  };
  const about = (agent: ListedAgent) =>
    [
      mine(agent)
        ? ""
        : $_t("Connected by {name}", { values: { name: agent.person.name } }),
      agent.lastUsedAt
        ? $_t("Used {ago}", {
            values: { ago: ago(agent.lastUsedAt, $clock, $locale ?? undefined) },
          })
        : $_t("Not used yet"),
      $_t("Key ends with {ending}", { values: { ending: agent.ending } }),
      ranOut(agent)
        ? ""
        : agent.expiresAt
          ? $_t("Works until {day}", { values: { day: day(agent.expiresAt) } })
          : $_t("Works until somebody ends it"),
    ]
      .filter(Boolean)
      .join(" · ");

  const end = async (again: () => Promise<void>) => {
    try {
      await new AgentApi().end(ending!.uid);
      Toast.success(t("Ended. Its key doesn't work any more"), 4000);
    } catch (error) {
      const { status, message } = error as RequestError;
      Toast.error(t(status === 404 ? message : requestProblem(status)));
    }
    await again();
  };
</script>

<RecordList
  title={$_t("Agents")}
  lead={$_t(
    "An agent such as Claude can look at your fleet and answer questions about it. It can't change anything, and it can't send anything to a device.",
  )}
  create={{ label: $_t("Connect an agent"), onclick: () => (connecting = true) }}
  role={UserRoles.MANAGER}
  {load}
  empty={{
    title: $_t("No agents yet"),
    text: $_t(
      "Connect one, then ask it which devices are offline or where it was warmest today.",
    ),
  }}
>
  {#snippet row(agent, { sites })}
    <li class="item">
      <div class="min-w-0">
        <h2>{agent.name}</h2>
        <p class="text-[13px]/5 text-muted">{looksAt(agent, sites)}</p>
        <p class="mt-1 text-[13px]/5 text-muted">{about(agent)}</p>
        {#if !agent.allowed}
          <p class="mt-1.5 text-[13px]/5">
            <Status kind="attention" wrap
              >{$_t("{name} is no longer a manager, so it can't come in.", {
                values: { name: agent.person.name },
              })}</Status
            >
          </p>
        {:else if ranOut(agent)}
          <p class="mt-1.5 text-[13px]/5">
            <Status kind="attention" wrap
              >{$_t("Its key ran out on {day}. Connect it again.", {
                values: { day: day(agent.expiresAt!) },
              })}</Status
            >
          </p>
        {/if}
      </div>
      <Button
        onclick={() => {
          ending = agent;
          asking = true;
        }}>{$_t("End")}<span class="sr-only">&nbsp;{agent.name}</span></Button
      >
    </li>
  {/snippet}
  {#snippet below({ sites }, again)}
    <ConnectAgent bind:open={connecting} {sites} onconnected={again} />
    <DestroyModelModal
      bind:open={asking}
      title={$_t("End {name}?", { values: { name: ending?.name ?? "" } })}
      body={$_t("Its key stops working at once, wherever it is used.")}
      btnText="End"
      onDestroy={() => end(again)}
    />
  {/snippet}
</RecordList>
