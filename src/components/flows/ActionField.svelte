<script lang="ts">
  import { Button, Field, Switch } from "$components/ui";
  import { _t, type ServiceField } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  import Remove from "./Remove.svelte";
  import ValueField from "./ValueField.svelte";
  /** One thing that the action of a connection asks for. */
  let {
    step,
    field,
    value,
    onchange,
  }: {
    step: string;
    field: ServiceField;
    value: unknown;
    onchange: (value: unknown) => void;
  } = $props();

  const studio = useStudio();
  const now = $derived(value ?? field.default);
  const label = $derived(
    field.optional
      ? $_t("{name} (optional)", { values: { name: $_t(field.title ?? field.key) } })
      : $_t(field.title ?? field.key),
  );
  const pairs = $derived(
    field.kind === "pairs" && now && typeof now === "object"
      ? (Object.entries(now) as [string, string][])
      : [],
  );
  const setPairs = (next: [string, string][]) =>
    onchange(next.length ? Object.fromEntries(next) : undefined);
</script>

{#if field.kind === "choice"}
  <Field {label}>
    {#snippet children(attributes)}
      <select
        {...attributes}
        class="control"
        disabled={!studio.editable}
        value={now ?? ""}
        onchange={(event) => onchange(event.currentTarget.value || undefined)}
      >
        {#if now === undefined || field.optional}<option value=""></option>{/if}
        {#each field.choices ?? [] as choice (choice)}
          <option value={choice}>{choice}</option>
        {/each}
      </select>
    {/snippet}
  </Field>
{:else if field.kind === "yes-no"}
  <Switch
    {label}
    disabled={!studio.editable}
    checked={now === true}
    onchange={(checked) => onchange(checked)}
  />
{:else if field.kind === "pairs"}
  <div class="grid gap-2">
    <p class="text-[13px]/[18px] text-muted">{label}</p>
    {#each pairs as [key, one], i (i)}
      <div class="grid min-w-0 gap-2.5 rounded-lg border border-hairline p-3">
        <div class="flex gap-1">
          <input
            class="control min-w-0 flex-1 font-mono text-[13px]!"
            aria-label={$_t("Name")}
            placeholder={$_t("Name")}
            autocapitalize="off"
            spellcheck="false"
            readonly={!studio.editable}
            value={key}
            onchange={(event) =>
              setPairs(pairs.with(i, [event.currentTarget.value.trim(), one]))}
          />
          {#if studio.editable}
            <Remove
              label={$_t("Remove {name}", { values: { name: key } })}
              onclick={() => setPairs(pairs.toSpliced(i, 1))}
            />
          {/if}
        </div>
        <ValueField
          {step}
          label={$_t("Value")}
          value={one}
          onchange={(next) => setPairs(pairs.with(i, [key, next as string]))}
        />
      </div>
    {/each}
    {#if studio.editable && !pairs.some(([key]) => !key)}
      <div>
        <Button onclick={() => setPairs([...pairs, ["", ""]])}
          >{$_t("Add one")}</Button
        >
      </div>
    {/if}
  </div>
{:else}
  <ValueField
    {step}
    {label}
    hint={field.hint ? $_t("For example {example}", { values: { example: field.hint } }) : ""}
    value={now}
    json={field.kind === "json"}
    onchange={(next) => {
      const number = field.kind === "number" && typeof next === "string" && next.trim();
      onchange(number && Number.isFinite(Number(next)) ? Number(next) : next || undefined);
    }}
  />
{/if}
