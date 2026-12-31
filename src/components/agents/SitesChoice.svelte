<script lang="ts">
  import { Choices } from "$components/ui";
  import { _t, type ISite } from "$lib";
  /** The devices that an agent or an app is about. Without sites there is nothing to choose. */
  let {
    about = $bindable(),
    chosen = $bindable(),
    places,
  }: {
    about: "all" | "some";
    /** The sites, when it is about some. */
    chosen: string[];
    places: ISite[];
  } = $props();
</script>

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
      <legend class="mb-1.5 text-[13px]/[18px] text-muted">{$_t("Sites")}</legend>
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
          <span class="min-w-0 text-[13px]/5 font-medium break-words">{site.name}</span>
        </label>
      {/each}
    </fieldset>
  {/if}
{/if}
