<script lang="ts">
  import { Choices, Field } from "$components/ui";
  import { _t, type AgentRight, type AgentRules, type ISite } from "$lib";
  import { LONGEST_NAME, RIGHTS } from "$lib/agents";
  import KeyLasts from "./KeyLasts.svelte";
  import SitesChoice from "./SitesChoice.svelte";
  /** What an agent may do, wherever somebody decides that. */
  let {
    name = $bindable(),
    may = $bindable(),
    about = $bindable(),
    chosen = $bindable(),
    lasts = $bindable(0),
    ending = "",
    places,
    rules,
  }: {
    name: string;
    may: AgentRight;
    about: "all" | "some";
    /** The sites, when it is about some. */
    chosen: string[];
    /** Which of KEY_LASTS. */
    lasts?: number;
    /** Asks how long, with this in front of it. */
    ending?: string;
    places: ISite[];
    rules: AgentRules;
  } = $props();
</script>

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
          "For now nothing an agent does reaches a device. An admin allows that under Agents.",
        )}
      </p>
    {/if}
  </div>
  <SitesChoice bind:about bind:chosen {places} />
  {#if ending}
    <KeyLasts label={ending} hint={$_t("You can end it at any moment.")} bind:lasts />
  {/if}
