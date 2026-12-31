<script lang="ts">
  import { Field } from "$components/ui";
  import { _t } from "$lib";
  import { KEY_LASTS } from "$lib/agents";
  /** How long something can come in. `lasts` is which of KEY_LASTS. */
  let {
    label,
    hint,
    lasts = $bindable(),
  }: { label: string; hint: string; lasts: number } = $props();
</script>

<Field {label} {hint}>
  {#snippet children(field)}
    <select {...field} class="control" bind:value={lasts}>
      {#each KEY_LASTS as { label }, i (label)}
        <option value={i}>{$_t(label)}</option>
      {/each}
    </select>
  {/snippet}
</Field>
