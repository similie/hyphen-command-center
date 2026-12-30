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
    type UUID,
  } from "$lib";
  import { KEY_LASTS, LONGEST_NAME, RIGHTS } from "$lib/agents";
  import ToCopy from "./ToCopy.svelte";
  /** Connects an agent and shows its key once, or changes what one may do. */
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
    [lasts, problem, made] = [0, "", undefined];
  });

  const address = $derived(`${page.url.origin}/mcp`);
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
  {:else}
    <form {id} class="grid gap-5" onsubmit={save}>
      {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
      <p>
        {$_t(
          "An agent looks at the fleet for you, and does with your devices what you allow here. What it reads goes to the company that runs it.",
        )}
      </p>
      <Field
        label={$_t("Name")}
        hint={$_t("To recognise it later, such as Claude on my laptop.")}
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
      <div class="grid gap-2">
        <Choices
          legend={$_t("What it may do")}
          bind:value={may}
          choices={RIGHTS.map(({ value, label, about }) => ({
            value,
            label: $_t(label),
            about: $_t(about),
          }))}
        />
        {#if !rules.control}
          <p class="text-[13px]/5 text-muted">
            {$_t(
              "For now nothing an agent does reaches a device. An admin allows that on this page.",
            )}
          </p>
        {/if}
      </div>
      {#if sites.length}
        <Choices
          legend={$_t("Which devices")}
          bind:value={about}
          choices={[
            {
              value: "all",
              label: $_t("The whole fleet"),
              about: $_t("Also devices and sites that you add later."),
            },
            {
              value: "some",
              label: $_t("Only some sites"),
              about: $_t("It never hears that there are others."),
            },
          ]}
        />
        {#if about === "some"}
          <fieldset class="grid gap-2">
            <legend class="mb-1.5 text-[13px]/[18px] text-muted"
              >{$_t("Sites")}</legend
            >
            {#each sites as site (site.id)}
              <label
                class="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-hairline px-3 py-2 hover:border-border-strong"
              >
                <input
                  type="checkbox"
                  class="size-4 flex-none rounded border-border-strong bg-surface text-on"
                  value={site.id}
                  bind:group={chosen}
                />
                <span class="min-w-0 text-[13px]/5 font-medium break-words"
                  >{site.name}</span
                >
              </label>
            {/each}
          </fieldset>
        {/if}
      {/if}
      {#if !agent}
        <Field
          label={$_t("The key works for")}
          hint={$_t("You can end it at any moment.")}
        >
          {#snippet children(field)}
            <select {...field} class="control" bind:value={lasts}>
              {#each KEY_LASTS as { label }, i (label)}
                <option value={i}>{$_t(label)}</option>
              {/each}
            </select>
          {/snippet}
        </Field>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    {#if made}
      <Button kind="main" onclick={() => (open = false)}>{$_t("Done")}</Button>
    {:else}
      <Button onclick={() => (open = false)}>{$_t("Cancel")}</Button>
      <Button
        kind="main"
        type="submit"
        form={id}
        {busy}
        disabled={about === "some" && !chosen.length}
        >{agent ? $_t("Save") : $_t("Make its key")}</Button
      >
    {/if}
  {/snippet}
</Drawer>
