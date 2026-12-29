<script lang="ts">
  import { _t } from "$lib";
  import { fieldChoices, NO_FIELDS } from "$lib/flows/choices";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { SearchOutline } from "flowbite-svelte-icons";
  import Picker, { type ChoiceGroup } from "./Picker.svelte";
  /** The name of a place in the message, such as payload.t. */
  let {
    step,
    label,
    placeholder = "",
    value,
    groups,
    row = false,
    onchange,
    onpick,
  }: {
    step: string;
    label: string;
    placeholder?: string;
    value: string;
    /** Something else to choose from than all fields. */
    groups?: ChoiceGroup[];
    /** In a grid with other fields: then the list gets the whole width. */
    row?: boolean;
    onchange: (value: string) => void;
    onpick?: (value: string) => void;
  } = $props();
  const studio = useStudio();
  let choosing = $state(false);
</script>

<div class={row ? "contents" : "grid min-w-0 gap-1.5"}>
  <div class="flex min-w-0">
    <input
      class="control min-w-0 flex-1 font-mono text-[13px]! {studio.editable
        ? 'rounded-r-none!'
        : ''}"
      aria-label={label}
      autocapitalize="off"
      spellcheck="false"
      {placeholder}
      readonly={!studio.editable}
      {value}
      oninput={(event) => onchange(event.currentTarget.value)}
    />
    {#if studio.editable}
      <button
        type="button"
        class="grid w-10 flex-none place-items-center rounded-r-lg border border-l-0 border-hairline text-ink hover:border-border-strong"
        aria-expanded={choosing}
        aria-label={$_t("Choose for {name}", { values: { name: label } })}
        title={$_t("Choose")}
        onclick={() => (choosing = !choosing)}
        ><SearchOutline class="size-4" aria-hidden="true" /></button
      >
    {/if}
  </div>
  {#if choosing}
    <div class="order-last col-span-full min-w-0">
    <Picker
      groups={groups ?? fieldChoices(studio, step)}
      empty={NO_FIELDS()}
      onpick={(picked) => {
        choosing = false;
        (onpick ?? onchange)(picked);
      }}
      onclose={() => (choosing = false)}
    />
    </div>
  {/if}
</div>
