<script lang="ts">
  import { _t, type CommandInput } from "$lib";
  /** What to type for a function, as somebody described it. Anything goes when nobody did. */
  let {
    input,
    label,
    optional = false,
    value = $bindable(),
  }: {
    input?: CommandInput;
    label: string;
    /** Only an example. */
    optional?: boolean;
    value: string;
  } = $props();
</script>

{#if input?.kind === "choice"}
  <select class="control" aria-label={label} required={!optional} bind:value>
    <option value="" disabled>{$_t("Choose")}</option>
    {#each input.choices ?? [] as choice (choice.value)}
      <option value={choice.value}>{choice.label}</option>
    {/each}
  </select>
{:else if input?.kind === "number"}
  <span class="flex items-center gap-2">
    <input
      class="control"
      type="number"
      aria-label={label}
      required={!optional}
      min={input.min}
      max={input.max}
      step={input.whole ? 1 : "any"}
      bind:value={() => value, (typed) => (value = String(typed ?? ""))}
    />
    {#if input.unit}<span class="text-[13px]/5 text-muted">{input.unit}</span
      >{/if}
  </span>
{:else if input?.kind !== "none"}
  <input
    class="control"
    type={input?.secret ? "password" : "text"}
    aria-label={label}
    placeholder={input?.hint}
    required={!!input && !optional}
    autocomplete={input?.secret ? "new-password" : "off"}
    autocapitalize="off"
    spellcheck="false"
    bind:value
  />
{/if}
