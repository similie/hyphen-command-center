<script lang="ts">
  import { page } from "$app/state";
  import { Toast } from "$components/toasts";
  import { Button, Choices, Drawer, Field, Message } from "$components/ui";
  import {
    _t,
    AgentApi,
    requestProblem,
    RequestError,
    t,
    type AgentRight,
    type AgentRules,
    type ConnectedAgent,
    type ISite,
    type ListedAgent,
    type MadeAgentProgram,
    type UUID,
  } from "$lib";
  import { KEY_LASTS, LONGEST_NAME } from "$lib/agents";
  import AgentFields from "./AgentFields.svelte";
  import ToCopy from "./ToCopy.svelte";
  /** Says how an agent comes in, and makes what it needs for that. Or changes what one may do. */
  let {
    open = $bindable(false),
    agent,
    sites,
    rules,
    ondone,
  }: {
    open?: boolean;
    /** The one to change. Without it, it makes a new one. */
    agent?: ListedAgent;
    sites: ISite[];
    rules: AgentRules;
    ondone: () => Promise<unknown>;
  } = $props();
  const id = $props.id();

  let name = $state("");
  let may = $state<AgentRight>("look");
  let about = $state<"all" | "some">("all");
  let chosen = $state<string[]>([]);
  let lasts = $state(0);
  let busy = $state(false);
  let problem = $state("");
  let made = $state.raw<ConnectedAgent>();
  let way = $state<"signs-in" | "key" | "client">("signs-in");
  /** For a client ID: where the program wants people to come back to. */
  let back = $state("");
  let program = $state.raw<MadeAgentProgram>();
  const makes = $derived(!agent && !made && !program);

  let was = false;
  $effect(() => {
    if (open === was) return;
    was = open;
    // It keeps what is on it until it is gone.
    if (!open) return;
    name = agent?.name ?? "";
    may = agent?.may ?? "look";
    about = agent?.sites ? "some" : "all";
    // One that was deleted can't be chosen again.
    chosen = (agent?.sites ?? []).filter((one) => sites.some((site) => site.id === one));
    [lasts, problem, made, program] = [0, "", undefined, undefined];
    [way, back] = ["signs-in", ""];
  });

  const address = $derived(`${page.url.origin}/mcp`);
  /** Programs that sign in compare this one letter by letter. */
  const signInAt = $derived.by(() => {
    const url = page.data.config?.applicationURL ?? "";
    return `${URL.canParse(url) ? new URL(url).origin : page.url.origin}/mcp`;
  });
  const save = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    const settings = {
      name,
      may,
      sites: about === "all" ? null : (chosen as UUID[]),
    };
    try {
      if (agent) {
        await new AgentApi().change(agent.uid, settings);
        open = false;
        Toast.success(t("Saved. It holds from its next question on"), 4000);
      } else if (way === "client") {
        const addresses = back.split(/\s+/).filter(Boolean);
        program = await new AgentApi().makeProgram({ name, addresses });
      } else {
        made = await new AgentApi().connect({ ...settings, days: KEY_LASTS[lasts].days });
      }
      await ondone().catch(() => {});
    } catch (error) {
      const { status, message } = error as RequestError;
      problem = [400, 404, 409].includes(status) ? message : requestProblem(status);
    }
    busy = false;
  };
</script>

<Drawer
  bind:open
  title={made
    ? $_t("{name} can come in", { values: { name: made.agent.name } })
    : program
      ? $_t("{name} can ask to come in", { values: { name: program.program.name } })
      : agent
        ? $_t("Change {name}", { values: { name: agent.name } })
        : $_t("Connect an agent")}
>
  {#if made}
    <div class="grid gap-5">
      <Message kind="warning" title={$_t("Copy the key now")}>
        {$_t(
          "Nobody can read it again, not even an admin. Whoever has it can do what this agent can do.",
        )}
      </Message>
      <ToCopy label={$_t("Address")} value={address} />
      <ToCopy
        label={$_t("Key")}
        value={made.key}
        hint={$_t(
          "Programs ask for it as a Bearer token, or as the header Authorization with the word Bearer in front.",
        )}
      />
      <ToCopy
        label={$_t("Or paste this for Claude Code")}
        value={`claude mcp add --transport http hyphen ${address} --header "Authorization: Bearer ${made.key}"`}
      />
    </div>
  {:else if program}
    <div class="grid gap-5">
      <Message kind="warning" title={$_t("Copy the secret now")}>
        {$_t("Nobody can read it again, not even an admin.")}
      </Message>
      <ToCopy label={$_t("Address")} value={signInAt} />
      <ToCopy label={$_t("Client ID")} value={program.program.uid} />
      <ToCopy label={$_t("Client secret")} value={program.secret} />
      <p>
        {$_t(
          "Fill these in there. The program then opens Hyphen, and you choose what it may do.",
        )}
      </p>
    </div>
  {:else}
    <form {id} class="grid gap-5" onsubmit={save}>
      {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
      <p>
        {$_t(
          "An agent looks at the fleet for you, and does with your devices what you allow. What it reads goes to the company that runs it.",
        )}
      </p>
      {#if !agent}
        <Choices
          legend={$_t("How it comes in")}
          bind:value={way}
          choices={[
            {
              value: "signs-in",
              label: $_t("You let it in from its program"),
              about: $_t(
                "For Claude, Experts and others that only need an address. They open Hyphen, and you choose there what they may do.",
              ),
            },
            {
              value: "key",
              label: $_t("With a key"),
              about: $_t("For a program that can't open a page to ask you."),
            },
            {
              value: "client",
              label: $_t("With a client ID"),
              about: $_t("For a program that asks you for a client ID and a secret."),
            },
          ]}
        />
      {/if}
      {#if !agent && way === "signs-in"}
        <ToCopy
          label={$_t("Address")}
          value={signInAt}
          hint={$_t("Add this as an MCP server in the program, sometimes called a connector.")}
        />
        <ToCopy
          label={$_t("Or paste this for Claude Code")}
          value={`claude mcp add --transport http hyphen ${signInAt}`}
          hint={$_t("Then start claude, type /mcp, choose hyphen and sign in.")}
        />
      {:else if !agent && way === "client"}
        <Field
          label={$_t("Name of the program")}
          hint={$_t("You see it when it asks to come in.")}
        >
          {#snippet children(field)}
            <input
              {...field}
              class="control"
              autocomplete="off"
              maxlength={LONGEST_NAME}
              required
              bind:value={name}
            />
          {/snippet}
        </Field>
        <Field
          label={$_t("Address to go back to")}
          hint={$_t(
            "The program shows it as its callback or redirect address. One on each line, if there are more.",
          )}
        >
          {#snippet children(field)}
            <textarea
              {...field}
              class="control min-h-20 font-mono text-[13px]"
              autocapitalize="none"
              spellcheck="false"
              placeholder="https://"
              required
              bind:value={back}
            ></textarea>
          {/snippet}
        </Field>
      {:else}
        <AgentFields
          bind:name
          bind:may
          bind:about
          bind:chosen
          bind:lasts
          ending={agent ? "" : $_t("The key works for")}
          places={sites}
          {rules}
        />
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    {#if made || program || (makes && way === "signs-in")}
      <Button kind="main" onclick={() => (open = false)}>{$_t("Done")}</Button>
    {:else}
      <Button onclick={() => (open = false)}>{$_t("Cancel")}</Button>
      <Button
        kind="main"
        type="submit"
        form={id}
        {busy}
        disabled={(agent || way === "key") && about === "some" && !chosen.length}
        >{agent
          ? $_t("Save")
          : way === "key"
            ? $_t("Make its key")
            : $_t("Make a client ID")}</Button
      >
    {/if}
  {/snippet}
</Drawer>
