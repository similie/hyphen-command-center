<script lang="ts">
  import { page } from "$app/state";
  import { Button, Choices, Drawer, Field, Message } from "$components/ui";
  import {
    _t,
    AgentApi,
    requestProblem,
    RequestError,
    type ConnectedAgent,
    type ISite,
    type UUID,
  } from "$lib";
  import { KEY_LASTS, LONGEST_NAME } from "$lib/agents";
  import ToCopy from "./ToCopy.svelte";
  /** Makes a key for an agent, and shows it once. */
  let {
    open = $bindable(false),
    sites,
    onconnected,
  }: {
    open?: boolean;
    sites: ISite[];
    onconnected: () => Promise<unknown>;
  } = $props();
  const id = $props.id();

  let name = $state("");
  let about = $state<"all" | "some">("all");
  let chosen = $state<string[]>([]);
  let lasts = $state(0);
  let busy = $state(false);
  let problem = $state("");
  let made = $state.raw<ConnectedAgent>();

  $effect(() => {
    if (open) return;
    [name, about, chosen, lasts, problem, made] = ["", "all", [], 0, "", undefined];
  });

  const address = $derived(`${page.url.origin}/mcp`);
  const connect = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    try {
      made = await new AgentApi().connect({
        name,
        sites: about === "all" ? null : (chosen as UUID[]),
        days: KEY_LASTS[lasts].days,
      });
      await onconnected().catch(() => {});
    } catch (error) {
      const { status, message } = error as RequestError;
      problem = [400, 409].includes(status) ? message : requestProblem(status);
    }
    busy = false;
  };
</script>

<Drawer
  bind:open
  title={made
    ? $_t("{name} can come in", { values: { name: made.agent.name } })
    : $_t("Connect an agent")}
>
  {#if made}
    <div class="grid gap-5">
      <Message kind="warning" title={$_t("Copy the key now")}>
        {$_t(
          "Nobody can read it again, not even an admin. Whoever has it can look at what this agent can look at.",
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
    <form {id} class="grid gap-5" onsubmit={connect}>
      {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
      <p>
        {$_t(
          "An agent looks at the fleet for you. It can't change anything, and it can't send anything to a device. What it reads goes to the company that runs it.",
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
      {#if sites.length}
        <Choices
          legend={$_t("What it can look at")}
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
        >{$_t("Make its key")}</Button
      >
    {/if}
  {/snippet}
</Drawer>
