<script lang="ts">
  import type { Snippet } from "svelte";
  /**
   * Rows are <tr> with <td data-label="Column">. On a phone each row becomes a
   * short list, and data-label is the name in front of the value.
   */
  let {
    caption,
    columns,
    loading = "",
    children,
  }: {
    caption: string;
    /** An empty name is a column of buttons. */
    columns: string[];
    /** While this has words, grey lines stand in for the rows. */
    loading?: string;
    children: Snippet;
  } = $props();
</script>

<table class="data-table" aria-busy={!!loading}>
  <caption class="sr-only">{loading || caption}</caption>
  <thead>
    <tr>
      {#each columns as column, i (i)}
        <th scope="col">{column}</th>
      {/each}
    </tr>
  </thead>
  <tbody>
    {#if loading}
      {#each [62, 48, 70, 55, 40, 66] as width (width)}
        <tr aria-hidden="true">
          {#each columns as column, i (i)}
            <td data-label={column}>
              <span
                class="block h-3.5 animate-pulse rounded-md bg-hairline"
                style="width:{i ? width * 0.8 : width}%"
              ></span>
            </td>
          {/each}
        </tr>
      {/each}
    {:else}
      {@render children()}
    {/if}
  </tbody>
</table>
