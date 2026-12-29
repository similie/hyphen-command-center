<script lang="ts">
  import { _t } from "$lib/i18n";
  import type { Snippet } from "svelte";
  import Button from "./Button.svelte";
  /**
   * Rows are <tr> with <td data-label="Column">. On a phone each row becomes a
   * short list, and data-label is the name in front of the value.
   */
  let {
    caption,
    columns,
    loading = "",
    retry,
    children,
  }: {
    caption: string;
    /** An empty name is a column of buttons. */
    columns: string[];
    /** While this has words, grey lines stand in for the rows. */
    loading?: string;
    /** Offered when loading takes long. */
    retry?: () => void;
    children: Snippet;
  } = $props();

  const SLOW_AFTER = 10_000;
  let slow = $state(false);
  let tries = $state(0);
  $effect(() => {
    tries;
    if (!loading) return;
    const timer = setTimeout(() => (slow = true), SLOW_AFTER);
    return () => {
      clearTimeout(timer);
      slow = false;
    };
  });
</script>

{#if slow}
  <div
    role="status"
    class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-hairline px-3.5 py-2.5"
  >
    <p>
      {$_t("This is taking longer than usual. Your connection may be slow.")}
    </p>
    {#if retry}
      <Button
        onclick={() => {
          tries++;
          retry();
        }}>{$_t("Try again")}</Button
      >
    {/if}
  </div>
{/if}

<table class="data-table" aria-busy={!!loading}>
  <caption class="sr-only">{loading || caption}</caption>
  <thead>
    <tr>
      {#each columns as column, i (i)}
        {#if column}<th scope="col">{column}</th>{:else}<td></td>{/if}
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
