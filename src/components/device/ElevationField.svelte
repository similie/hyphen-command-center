<script lang="ts">
  import { Field } from "$components/ui";
  import { _t } from "$lib";
  /** For a height that somebody knows better than GPS does. */
  let { value = $bindable() }: { value: number | null | undefined } = $props();
</script>

<Field
  label={$_t("Elevation, metres above the sea")}
  hint={$_t("What you type in stays, also when the device looks for its place again.")}
>
  {#snippet children(attributes)}
    <input
      {...attributes}
      class="control"
      type="number"
      step="any"
      min="-12000"
      max="10000"
      bind:value
    />
  {/snippet}
</Field>
