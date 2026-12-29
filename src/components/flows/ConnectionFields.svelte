<script lang="ts">
  import { Button, Field, Switch } from "$components/ui";
  import { _t, t, type ServiceField, type SignInKind } from "$lib";
  import type { Connecting } from "$lib/flows/connecting.svelte";
  import { SIGN_IN_WORDS } from "$lib/flows/services";
  import { bodyFrom, bodyText } from "$lib/flows/values";
  import { untrack } from "svelte";
  import Remove from "./Remove.svelte";
  /** What a service asks for: its settings, and how Hyphen signs in there. */
  let { draft }: { draft: Connecting } = $props();
  const service = $derived(draft.service);
  const title = ({ key, title, optional }: ServiceField) => {
    const words = $_t(title ?? key);
    return optional ? $_t("{name} (optional)", { values: { name: words } }) : words;
  };
  /** Most people never change it, so it doesn't stand in the way. */
  const isUsual = ({ kind, default: usual }: ServiceField) => kind === "address" && !!usual;
</script>

{#snippet asked(field: ServiceField)}
  {#if field.kind === "yes-no"}
    <Switch
      label={title(field)}
      checked={(draft.values[field.key] ?? field.default) === true}
      onchange={(checked) => (draft.values[field.key] = checked)}
    />
  {:else}
    <Field
      label={title(field)}
      hint={field.hint
        ? $_t("For example {example}", { values: { example: field.hint } })
        : ""}
    >
      {#snippet children(attributes)}
        {#if field.kind === "choice"}
          <select
            {...attributes}
            class="control"
            required={!field.optional}
            value={draft.values[field.key] ?? field.default ?? ""}
            onchange={(event) => (draft.values[field.key] = event.currentTarget.value)}
          >
            <option value=""></option>
            {#each field.choices ?? [] as choice (choice)}
              <option value={choice}>{choice}</option>
            {/each}
          </select>
        {:else if field.kind === "json" || field.kind === "pairs"}
          <textarea
            {...attributes}
            class="control font-mono text-[13px]!"
            rows="4"
            required={!field.optional}
            value={draft.values[field.key] ? bodyText(draft.values[field.key]) : ""}
            onchange={(event) =>
              (draft.values[field.key] = bodyFrom(event.currentTarget.value).value)}
          ></textarea>
        {:else}
          <input
            {...attributes}
            class="control"
            type={field.kind === "number"
              ? "number"
              : field.kind === "address"
                ? "url"
                : "text"}
            step="any"
            autocapitalize="off"
            spellcheck="false"
            required={!field.optional && field.default === undefined}
            value={draft.values[field.key] ?? field.default ?? ""}
            oninput={(event) => {
              const { value } = event.currentTarget;
              draft.values[field.key] =
                field.kind === "number" && value ? Number(value) : value;
            }}
          />
        {/if}
      {/snippet}
    </Field>
  {/if}
{/snippet}

{#each (service.fields ?? []).filter((field) => !isUsual(field)) as field (field.key)}
  {@render asked(field)}
{/each}

{#if draft.signIns.length > 1}
  <Field label={$_t("How Hyphen signs in there")}>
    {#snippet children(attributes)}
      <select
        {...attributes}
        class="control"
        value={draft.signIn.kind}
        onchange={(event) =>
          draft.signInWith(event.currentTarget.value as SignInKind)}
      >
        {#each draft.signIns as one (one.kind)}
          <option value={one.kind}>{$_t(SIGN_IN_WORDS[one.kind])}</option>
        {/each}
      </select>
    {/snippet}
  </Field>
{/if}
{#each draft.fields ?? [] as field (field.key)}
  <Field
    label={title(field)}
    hint={draft.kept.includes(field.key)
      ? $_t("One is saved, and nobody can read it. Write another to replace it.")
      : $_t("It is kept encrypted, and nobody can read it again.")}
  >
    {#snippet children(attributes)}
      <input
        {...attributes}
        class="control"
        type="password"
        autocomplete="new-password"
        data-1p-ignore
        data-lpignore="true"
        required={!field.optional && !draft.kept.includes(field.key)}
        placeholder={draft.kept.includes(field.key) ? "••••••••" : ""}
        value={draft.secrets[field.key] ?? ""}
        oninput={(event) => (draft.secrets[field.key] = event.currentTarget.value)}
      />
    {/snippet}
  </Field>
{/each}
{#if draft.signIn.kind === "headers" && !draft.fields}
  <div class="grid gap-2">
    <p class="text-[13px]/5 text-muted">
      {$_t("Headers are kept encrypted, and nobody can read them again.")}
    </p>
    {#each draft.kept as key (key)}
      <div class="flex items-center gap-1">
        <span class="control min-w-0 flex-1 truncate font-mono text-[13px]!"
          >{key}: ••••••••</span
        >
        <Remove
          label={$_t("Remove {name}", { values: { name: key } })}
          onclick={() => (draft.gone = [...draft.gone, key])}
        />
      </div>
    {/each}
    {#each draft.headers as header, i (i)}
      <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] gap-1">
        <input
          class="control font-mono text-[13px]!"
          aria-label={$_t("Name of the header")}
          placeholder={$_t("Name")}
          autocapitalize="off"
          spellcheck="false"
          bind:value={header.key}
        />
        <input
          class="control"
          type="password"
          autocomplete="new-password"
          data-1p-ignore
          data-lpignore="true"
          aria-label={$_t("Value of the header")}
          placeholder={$_t("Value")}
          bind:value={header.value}
        />
        <Remove
          label={$_t("Remove {name}", {
            values: { name: header.key || t("this header") },
          })}
          onclick={() => draft.headers.splice(i, 1)}
        />
      </div>
    {/each}
    <div>
      <Button onclick={() => draft.headers.push({ key: "", value: "" })}
        >{$_t("Add a header")}</Button
      >
    </div>
  </div>
{/if}

{#each (service.fields ?? []).filter(isUsual) as field (field.key)}
  <details
    class="min-w-0"
    open={(untrack(() => draft.values[field.key]) ?? field.default) !== field.default}
  >
    <summary class="min-h-6 cursor-pointer text-[13px]/6 text-muted"
      >{$_t("Another address, for one that you run yourself")}</summary
    >
    <div class="pt-3">{@render asked(field)}</div>
  </details>
{/each}
