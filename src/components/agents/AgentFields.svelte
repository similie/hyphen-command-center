<script lang="ts">
  import { Choices, Field } from "$components/ui";
  import { _t, type AgentRight, type AgentRules, type ISite } from "$lib";
  import { KEY_LASTS, LONGEST_NAME, RIGHTS } from "$lib/agents";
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
  {#if places.length}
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
        {#each places as site (site.id)}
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
  {#if ending}
    <Field
      label={ending}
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
