<script lang="ts">
  import { Field } from "$components/ui";
  import { _t } from "$lib";
  import { newestOf, NO_FIELDS, valueChoices } from "$lib/flows/choices";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { bodyFrom, bodyText, referenceIn } from "$lib/flows/values";
  import { valueWords } from "$lib/flows/words";
  import { CloseOutline, SearchOutline } from "flowbite-svelte-icons";
  import Picker from "./Picker.svelte";
  import Remove from "./Remove.svelte";
  /**
   * A value that can come from the message. Chosen from the list it is shown
   * by its name; anything else is text, with values in it.
   */
  let {
    step,
    label,
    hint = "",
    placeholder = "",
    value,
    json = false,
    onchange,
    onremove,
  }: {
    /** The step it belongs to, which decides what is known. */
    step: string;
    label: string;
    hint?: string;
    placeholder?: string;
    value: unknown;
    /** Something to send: JSON, or text. */
    json?: boolean;
    onchange: (value: unknown) => void;
    /** It is one of a list. */
    onremove?: () => void;
  } = $props();

  const studio = useStudio();
  let choosing = $state(false);
  let input = $state<HTMLInputElement | HTMLTextAreaElement>();
  const asked = $derived(referenceIn(value));
  const newest = $derived(newestOf(studio, step, asked));

  // Written JSON is kept as somebody wrote it for as long as it says the same.
  let written = $state(bodyText(value ?? ""));
  $effect.pre(() => {
    const now = json ? bodyFrom(written).value : written;
    if (JSON.stringify(now) !== JSON.stringify(value ?? ""))
      written = bodyText(value ?? "");
  });
  const odd = $derived(json && bodyFrom(written).odd);
  const write = (text: string) => {
    written = text;
    onchange(json ? bodyFrom(text).value : text);
  };
  const pick = (picked: string) => {
    choosing = false;
    if (asked || !written.trim()) return write(picked);
    const at = input?.selectionStart ?? written.length;
    write(written.slice(0, at) + picked + written.slice(input?.selectionEnd ?? at));
  };
</script>

<div class="grid gap-1.5">
  <Field
    {label}
    hint={odd ? $_t("This isn't JSON yet, so it would go out as text.") : hint}
  >
    {#snippet children(attributes)}
      <div class="flex items-start gap-1.5">
        {#if asked}
          <button
            {...attributes}
            type="button"
            class="control flex min-w-0 flex-1 items-center text-left text-sm!"
            aria-label="{label}: {valueWords(value, studio.around)}"
            aria-expanded={choosing}
            disabled={!studio.editable}
            onclick={() => (choosing = !choosing)}
          >
            <span
              class="max-w-full truncate rounded-md bg-tint px-2 py-0.5 {asked.startsWith(
                'message.',
              )
                ? 'font-mono text-[13px]'
                : ''}">{valueWords(value, studio.around)}</span
            >
          </button>
          {#if studio.editable && !onremove}
            <button
              type="button"
              class="grid size-11 flex-none place-items-center rounded-lg border border-hairline text-muted hover:border-border-strong hover:text-ink"
              aria-label={$_t("Write something else for {name}", {
                values: { name: label },
              })}
              title={$_t("Write something else")}
              onclick={() => write("")}
              ><CloseOutline class="size-4" aria-hidden="true" /></button
            >
          {/if}
        {:else}
          {#if json}
            <textarea
              {...attributes}
              bind:this={input}
              class="control min-w-0 flex-1 font-mono text-[13px]!"
              rows={Math.min(12, Math.max(4, written.split("\n").length))}
              autocapitalize="off"
              spellcheck="false"
              {placeholder}
              readonly={!studio.editable}
              value={written}
              oninput={(event) => write(event.currentTarget.value)}
            ></textarea>
          {:else}
            <input
              {...attributes}
              bind:this={input}
              class="control min-w-0 flex-1"
              autocapitalize="off"
              spellcheck="false"
              {placeholder}
              readonly={!studio.editable}
              value={written}
              oninput={(event) => write(event.currentTarget.value)}
            />
          {/if}
          {#if studio.editable}
            <button
              type="button"
              class="grid size-11 flex-none place-items-center rounded-lg border border-hairline text-ink hover:border-border-strong"
              aria-expanded={choosing}
              aria-label={$_t("Choose a value for {name}", {
                values: { name: label },
              })}
              title={$_t("Choose a value")}
              onclick={() => (choosing = !choosing)}
              ><SearchOutline class="size-4" aria-hidden="true" /></button
            >
          {/if}
        {/if}
        {#if onremove && studio.editable}
          <Remove
            label={$_t("Remove {name}", { values: { name: label } })}
            onclick={onremove}
          />
        {/if}
      </div>
    {/snippet}
  </Field>
  {#if choosing}
    <Picker
      groups={valueChoices(studio, step)}
      empty={NO_FIELDS()}
      onpick={pick}
      onclose={() => (choosing = false)}
    />
  {:else if newest}
    <p class="text-[13px]/5 text-muted">
      {$_t("Now {value}, on {device}", { values: newest })}
    </p>
  {/if}
</div>
