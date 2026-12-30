<script lang="ts">
  import { page } from "$app/state";
  import { DestroyModelModal, Toast } from "$components";
  import AgentCalls from "$components/agents/AgentCalls.svelte";
  import AgentForm from "$components/agents/AgentForm.svelte";
  import AgentPrograms from "$components/agents/AgentPrograms.svelte";
  import AgentRules from "$components/agents/AgentRules.svelte";
  import RecordList from "$components/fleet/RecordList.svelte";
  import { Button, Message, Status } from "$components/ui";
  import {
    _t,
    AgentApi,
    AgentRulesModel,
    clock,
    requestProblem,
    RequestError,
    SiteModel,
    siteUser,
    t,
    UserRoles,
    type AgentRules as Rules,
    type ISite,
    type ListedAgent,
  } from "$lib";
  import { RIGHTS } from "$lib/agents";
  import { whyNot } from "$lib/editing.svelte";
  import { ago } from "$lib/time-zones";
  import { locale } from "svelte-i18n";
  /** Who else works with the fleet: agents such as Claude. */
  let filling = $state(false);
  let asking = $state(false);
  let stopping = $state(false);
  let looking = $state(false);
  /** The one that a dialog is about. */
  let chosen = $state.raw<ListedAgent>();
  let rules = $state.raw<Rules>();
  let some = $state(false);
  const isAdmin = $derived($siteUser?.role === UserRoles.ADMIN);

  const load = async () => {
    const [agents, programs, sites, now] = await Promise.all([
      new AgentApi().all(),
      new AgentApi().programs(),
      new SiteModel().all(),
      new AgentRulesModel().rules(),
    ]);
    [rules, some] = [now, agents.length > 0];
    return {
      records: agents.map((agent) => ({ ...agent, id: agent.uid })),
      programs,
      sites,
      rules: now,
    };
  };
  const mine = ({ person }: ListedAgent) =>
    person.uid === page.data.session?.user?.uid;
  const day = (at: string) =>
    new Date(at).toLocaleDateString($locale ?? undefined, { dateStyle: "medium" });
  const ranOut = ({ expiresAt }: ListedAgent) =>
    !!expiresAt && Date.parse(expiresAt) <= $clock;
  const placesOf = ({ sites: some }: ListedAgent, sites: ISite[]) => {
    if (!some) return $_t("The whole fleet");
    const names = some.map(
      (id) =>
        sites.find((site) => site.id === id)?.name ?? $_t("a site that was deleted"),
    );
    return new Intl.ListFormat($locale ?? undefined).format(names);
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
      agent.ending
        ? $_t("Key ends with {ending}", { values: { ending: agent.ending } })
        : $_t("Signs in from {program}", { values: { program: agent.program ?? "" } }),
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
      await new AgentApi().end(chosen!.uid);
      Toast.success(t("Ended. It can't come in any more"), 4000);
    } catch (error) {
      const { status, message } = error as RequestError;
      Toast.error(t(status === 404 ? message : requestProblem(status)));
    }
    await again();
  };
  /** For every agent of this install. */
  const letIn = async (allowed: boolean, again: () => Promise<void>) => {
    const model = new AgentRulesModel();
    try {
      await (allowed ? model.change({ stopped: false }) : model.stop());
      Toast.success(
        allowed ? t("Agents can come in again") : t("All agents are stopped"),
        4000,
      );
    } catch (error) {
      console.error("Error stopping agents or letting them in:", error);
      Toast.error(whyNot(error, t("Nothing was changed. Try again in a moment.")));
    }
    await again();
  };
</script>

<RecordList
  title={$_t("Agents")}
  lead={$_t(
    "An agent such as Claude looks at your fleet and answers questions about it. Where you allow it, it also runs functions on devices.",
  )}
  create={{ label: $_t("Connect an agent"), onclick: () => ([chosen, filling] = [undefined, true]) }}
  role={UserRoles.MANAGER}
  {load}
  empty={{
    title: $_t("No agents yet"),
    text: $_t(
      "Connect one, then ask it which devices are offline or where it was warmest today.",
    ),
  }}
>
  {#snippet actions()}
    {#if some && rules && !rules.stopped}
      <Button kind="destructive" onclick={() => (stopping = true)}
        >{$_t("Stop all agents")}</Button
      >
    {/if}
  {/snippet}
  {#snippet above({ rules }, again)}
    {#if rules.stopped}
      <Message kind="warning" title={$_t("All agents are stopped")}>
        {isAdmin
          ? $_t("They get no answer until you let them in again.")
          : $_t("They get no answer until an admin lets them in again.")}
        {#snippet actions()}
          {#if isAdmin}
            <Button onclick={() => letIn(true, again)}>{$_t("Let them in again")}</Button>
          {/if}
        {/snippet}
      </Message>
    {/if}
  {/snippet}
  {#snippet row(agent, { sites })}
    <li class="item">
      <div class="min-w-0">
        <h2>{agent.name}</h2>
        <p class="text-[13px]/5 text-muted">
          {$_t(RIGHTS.find(({ value }) => value === agent.may)?.short ?? "")} · {placesOf(
            agent,
            sites,
          )}
        </p>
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
              >{$_t("Its time ran out on {day}. Connect it again.", {
                values: { day: day(agent.expiresAt!) },
              })}</Status
            >
          </p>
        {:else if agent.program && !agent.signedIn}
          <p class="mt-1.5 text-[13px]/5">
            <Status kind="attention" wrap
              >{$_t("It has to sign in again, from its program.")}</Status
            >
          </p>
        {/if}
      </div>
      <div class="flex flex-wrap gap-2.5">
        <Button onclick={() => ([chosen, looking] = [agent, true])}
          >{$_t("What it did")}<span class="sr-only">&nbsp;{agent.name}</span></Button
        >
        {#if mine(agent) && agent.allowed}
          <Button onclick={() => ([chosen, filling] = [agent, true])}
            >{$_t("Change")}<span class="sr-only">&nbsp;{agent.name}</span></Button
          >
        {/if}
        <Button onclick={() => ([chosen, asking] = [agent, true])}
          >{$_t("End")}<span class="sr-only">&nbsp;{agent.name}</span></Button
        >
      </div>
    </li>
  {/snippet}
  {#snippet below({ programs, sites, rules }, again)}
    {#if programs.length}<AgentPrograms {programs} ondone={again} />{/if}
    <AgentRules {rules} editable={isAdmin} ondone={again} />
    <AgentForm bind:open={filling} agent={chosen} {sites} {rules} ondone={again} />
    <AgentCalls bind:open={looking} agent={chosen} />
    <DestroyModelModal
      bind:open={stopping}
      title={$_t("Stop all agents?")}
      body={$_t(
        "They get no answer any more, whoever connected them, and what still waits for a device is canceled. Only an admin lets them in again.",
      )}
      btnText="Stop all"
      onDestroy={() => letIn(false, again)}
    />
    <DestroyModelModal
      bind:open={asking}
      title={$_t("End {name}?", { values: { name: chosen?.name ?? "" } })}
      body={$_t(
        "It can't come in any more, wherever it runs. What it still has waiting for a device is canceled.",
      )}
      btnText="End"
      onDestroy={() => end(again)}
    />
  {/snippet}
</RecordList>
