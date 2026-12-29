<script lang="ts">
  import { Button, Field, Message } from "../ui";
  import { _t } from "$lib/i18n";
  import { offsetFrom } from "$lib/field/visit";
  import type { FieldVisit } from "../visit.svelte";
  /** For any value that needs to know something about this one device. */
  let { visit }: { visit: FieldVisit } = $props();
  let picked = $state("");
  let typed = $state<number | null>(null);
  let done = $state("");
  const one = $derived(
    visit.adjustables.find(({ id }) => id === picked) ?? visit.adjustables[0],
  );
  const say = (value: number, more = 0) =>
    `${value.toFixed((one?.decimals ?? 0) + more)}${one?.unit ? ` ${one.unit}` : ""}`;
  const measured = $derived(one && one.raw !== null ? one.raw * one.scale : null);
  const to = $derived(
    one && typeof typed === "number" ? offsetFrom(one, typed) : undefined,
  );
  // It measures down to something, such as water, fuel or grain.
  const looksDown = $derived(measured !== null && measured < 0);

  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    if (!one || typeof typed !== "number" || to === undefined) return;
    await visit.setLevel(one, typed);
    done = $_t("Saved. {label} is {value} now.", {
      values: { label: one.label, value: say(typed) },
    });
    typed = null;
  };
</script>

{#if !one}
  <h1 tabindex="-1" class="outline-none!">{$_t("Nothing to set")}</h1>
  <p class="text-muted">
    {$_t("None of the highlights of this device ask for something you set on the spot.")}
  </p>
{:else}
  <h1 tabindex="-1" class="outline-none!">
    {$_t("Set {label}", { values: { label: one.label } })}
  </h1>
  {#if visit.adjustables.length > 1}
    <Field label={$_t("Which one")}>
      {#snippet children(attributes)}
        <select
          {...attributes}
          class="control"
          value={one.id}
          onchange={(event) => {
            picked = event.currentTarget.value;
            typed = null;
            done = "";
          }}
        >
          {#each visit.adjustables as { id, label } (id)}
            <option value={id}>{label}</option>
          {/each}
        </select>
      {/snippet}
    </Field>
  {/if}
  {#if measured === null}
    <Message kind="warning" title={$_t("The sensor gives no reading")}>
      {$_t("Without one there is nothing to work out. Wait for the next reading.")}
    </Message>
  {:else}
    {#if looksDown}
      <svg class="aspect-[340/190] w-full rounded-xl bg-raised" viewBox="0 0 340 190" aria-hidden="true">
        <path d="M0 128q42-12 85 0t85 0 85 0 85 0V190H0z" fill="var(--color-on)" opacity=".28" />
        <path d="M0 128q42-12 85 0t85 0 85 0 85 0" fill="none" stroke="var(--color-on)" stroke-width="2" />
        <path d="M60 24h84v10H60z" fill="var(--color-border-strong)" />
        <rect x="118" y="34" width="26" height="16" rx="4" fill="var(--color-ink)" />
        <path d="M131 54V122" stroke="var(--color-ink)" stroke-width="1.5" stroke-dasharray="4 5" />
        <text x="142" y="92" fill="var(--color-ink)" font-size="16" font-weight="500">{say(-measured)}</text>
        <rect x="248" y="34" width="22" height="156" fill="var(--color-raised)" stroke="var(--color-border-strong)" />
        {#each { length: 12 }, i}
          <path d="M248 {46 + i * 12}h{i % 4 ? 8 : 15}" stroke="var(--color-ink)" stroke-width="1.5" />
        {/each}
      </svg>
    {/if}
    <p>
      {looksDown
        ? $_t("The sensor measures {value} down.", { values: { value: say(-measured) } })
        : $_t("The sensor measures {value}.", { values: { value: say(measured) } })}
      {$_t("Now {label} says {value}.", {
        values: { label: one.label, value: say(measured + one.offset) },
      })}
    </p>
    <form class="grid gap-3.5" onsubmit={save}>
      <Field
        label={one.unit
          ? $_t("What is it really, in {unit}?", { values: { unit: one.unit } })
          : $_t("What is it really?")}
        hint={$_t("Read it off now, such as from a gauge next to the sensor.")}
      >
        {#snippet children(attributes)}
          <input
            {...attributes}
            class="control"
            type="number"
            step="any"
            inputmode="decimal"
            required
            bind:value={typed}
          />
        {/snippet}
      </Field>
      <p class="rounded-[10px] bg-tint px-3.5 py-3 text-[15px]/[22px]" role="status">
        {to !== undefined
          ? $_t("{ask}: {value}", { values: { ask: one.ask, value: say(to) } })
          : done ||
            $_t("{ask}: {value} now. It is worked out from what you type.", {
              values: { ask: one.ask, value: say(one.offset) },
            })}
      </p>
      <Button kind="main" type="submit" class="big">{$_t("Save")}</Button>
    </form>
  {/if}
{/if}
