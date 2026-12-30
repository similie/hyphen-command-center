<script lang="ts">
  import { page } from "$app/state";
  import { Step } from "$components/account";
  import AgentFields from "$components/agents/AgentFields.svelte";
  import { Button, Message } from "$components/ui";
  import {
    _t,
    AgentApi,
    requestProblem,
    RequestError,
    UserApi,
    type AgentRight,
    type UUID,
  } from "$lib";
  import { KEY_LASTS } from "$lib/agents";
  import { untrack } from "svelte";
  /** Where somebody lets the program of an agent in, and says what it may do. */
  let { data } = $props();

  const { before, program, sites = [] } = untrack(() => data);
  let name = $state(before?.name ?? program ?? "");
  let may = $state<AgentRight>(before?.may ?? "look");
  let about = $state<"all" | "some">(before?.sites ? "some" : "all");
  let chosen = $state<string[]>(
    (before?.sites ?? []).filter((one) => sites.some((site) => site.id === one)),
  );
  let lasts = $state(0);
  let busy = $state(false);
  let problem = $state("");

  const letIn = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    try {
      const { to } = await new AgentApi().letIn(page.url.search, {
        name,
        may,
        sites: about === "all" ? null : (chosen as UUID[]),
        days: KEY_LASTS[lasts].days,
      });
      // It stays busy until the program's own page is there.
      location.replace(to);
      return;
    } catch (error) {
      const { status, message } = error as RequestError;
      // The session ran out. This page asks to sign in and comes back.
      if (status === 401) return location.reload();
      problem = [400, 409].includes(status) ? message : requestProblem(status);
    }
    busy = false;
  };
  const signOut = async () => {
    await new UserApi().logout();
    location.reload();
  };
</script>

{#snippet who()}
  <p class="border-t border-hairline pt-4 text-[13px]/5 text-muted">
    {$_t("Signed in as {name}.", {
      values: { name: page.data.session?.user?.name ?? "" },
    })}
    <Button kind="text" onclick={signOut}>{$_t("Use another account")}</Button>
  </p>
{/snippet}

{#if data.wrong}
  <Step title={$_t("This program can't come in")}>
    <Message kind="problem" title={$_t(data.wrong)} />
    <div class="flex flex-wrap gap-2.5">
      {#if data.back}<Button kind="main" href={data.back}>{$_t("Go back to it")}</Button>{/if}
      <Button href="/">{$_t("Go to the fleet")}</Button>
    </div>
  </Step>
{:else if data.notYou || !data.rules}
  <Step title={$_t("You can't let agents in")}>
    {#snippet lead()}{$_t(
        "{program} wants to work with this Hyphen. Only managers and up can allow that. Ask whoever manages people here.",
        { values: { program: data.program ?? "" } },
      )}{/snippet}
    <div class="flex flex-wrap gap-2.5">
      <Button kind="main" href={data.back}>{$_t("Go back to it")}</Button>
      <Button href="/">{$_t("Go to the fleet")}</Button>
    </div>
    {@render who()}
  </Step>
{:else}
  <Step title={$_t("Let this agent in?")}>
    {#snippet lead()}{$_t(
        "A program that calls itself {program} wants to work with this Hyphen for you.",
        { values: { program: data.program ?? "" } },
      )}{/snippet}
    <Message
      title={data.here
        ? $_t("It runs on this computer, at {host}", { values: { host: data.host } })
        : $_t("It takes you back to {host}", { values: { host: data.host } })}
    >
      {$_t(
        "Only go on if you just started this yourself, in that program. Anybody can choose its name, so look at the address.",
      )}
    </Message>
    <form class="grid gap-5" onsubmit={letIn}>
      {#if data.before}
        <p>
          {$_t("It was in before. What you choose here also changes that agent.")}
        </p>
      {/if}
      <AgentFields
        bind:name
        bind:may
        bind:about
        bind:chosen
        bind:lasts
        ending={$_t("It can come in for")}
        places={sites}
        rules={data.rules}
      />
      <p class="text-[13px]/5 text-muted">
        {$_t("What it reads goes to the company that runs it.")}
      </p>
      {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
      <div class="flex flex-wrap gap-2.5">
        <Button
          kind="main"
          type="submit"
          {busy}
          disabled={about === "some" && !chosen.length}>{$_t("Let it in")}</Button
        >
        <Button href={data.back}>{$_t("No")}</Button>
      </div>
    </form>
    {@render who()}
  </Step>
{/if}
