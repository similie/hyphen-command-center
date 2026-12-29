<script lang="ts">
  import type { ICommandDescription } from "$lib/api/ellipsies/types";
  import { Button, Dialog, Field } from "../ui";
  import { nameInWords } from "$lib/field/functions";
  import { _t } from "$lib/i18n";
  import type { FieldVisit } from "../visit.svelte";
  /** One thing the device can do, as somebody described it. */
  let {
    visit,
    name,
    about,
  }: { visit: FieldVisit; name: string; about: ICommandDescription } = $props();
  const input = $derived(about.input);
  const title = $derived(nameInWords(name));
  const uid = $props.id();
  let value = $state("");
  let busy = $state(false);
  let asking = $state(false);
  let problem = $state("");
  let done = $state(false);

  const call = async () => {
    asking = false;
    busy = true;
    problem = "";
    done = false;
    problem = await visit.call(name, input.kind === "none" ? "" : String(value ?? ""), about);
    done = !problem;
    busy = false;
    if (input.secret) value = "";
  };
  const range = $derived(
    input.kind === "number" && input.min !== undefined && input.max !== undefined
      ? $_t("{min} to {max} {unit}", {
          values: { min: input.min, max: input.max, unit: input.unit ?? "" },
        }).trim()
      : (input.unit ?? ""),
  );
  const hints = $derived([about.description, range || input.hint].filter(Boolean));
</script>

<li class="border-b border-hairline py-4 last:border-0">
  <form
    class="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-2.5 gap-y-2"
    onsubmit={(event) => {
      event.preventDefault();
      if (about.confirm) asking = true;
      else void call();
    }}
  >
    {#if input.kind === "none"}
      <h2 class="self-center text-base">{title}</h2>
    {:else}
      <Field label={title}>
        {#snippet children(attributes)}
          {#if input.kind === "choice"}
            <select
              {...attributes}
              aria-describedby="{uid}-hints"
              class="control"
              required
              bind:value
            >
              <option value="" disabled>{$_t("Choose")}</option>
              {#each input.choices ?? [] as choice (choice.value)}
                <option value={choice.value}>{choice.label}</option>
              {/each}
            </select>
          {:else if input.kind === "number"}
            <input
              {...attributes}
              aria-describedby="{uid}-hints"
              class="control"
              type="number"
              inputmode={input.whole ? "numeric" : "decimal"}
              min={input.min}
              max={input.max}
              step={input.whole ? 1 : "any"}
              required
              bind:value
            />
          {:else}
            <input
              {...attributes}
              aria-describedby="{uid}-hints"
              class="control"
              type={input.secret ? "password" : "text"}
              autocomplete={input.secret ? "new-password" : "off"}
              autocapitalize="off"
              spellcheck="false"
              required
              bind:value
            />
          {/if}
        {/snippet}
      </Field>
    {/if}
    <Button
      type="submit"
      kind={about.confirm ? "destructive" : "plain"}
      class="big"
      {busy}
      >{busy ? $_t("Waiting") : input.kind === "none" ? $_t("Do it") : $_t("Set")}<span
        class="sr-only">&nbsp;{title}</span
      ></Button
    >
  </form>
  <div id="{uid}-hints" class="mt-2 grid gap-0.5 text-[15px] text-muted">
    {#each hints as hint (hint)}<p>{hint}</p>{/each}
  </div>
  <p class="mt-1 text-[15px] {problem ? 'text-offline' : 'text-muted'}" role="status">
    {#if busy}{$_t("The device answers when it is free. This can take a few minutes.")}
    {:else if problem}{problem}
    {:else if done}{$_t("Confirmed by the device")}{/if}
  </p>
</li>

{#if about.confirm}
  <Dialog bind:open={asking} {title}>
    <p>{about.confirm}</p>
    {#snippet footer()}
      <Button class="big" onclick={() => (asking = false)}>{$_t("Cancel")}</Button>
      <Button kind="destructive" class="big" onclick={call}>{$_t("Yes, do it")}</Button>
    {/snippet}
  </Dialog>
{/if}
