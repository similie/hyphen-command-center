<script lang="ts">
  import { _t } from "$lib/i18n";
  import Button from "./Button.svelte";
  /** Moves through a long list, some at a time. */
  let {
    count,
    limit,
    page = $bindable(1),
    onchange,
  }: {
    count: number;
    /** How many are on one page. */
    limit: number;
    page?: number;
    onchange: () => void;
  } = $props();
  const pages = $derived(Math.ceil(count / limit));
  const go = (to: number) => {
    page = to;
    onchange();
  };
</script>

{#if pages > 1}
  <nav class="flex flex-wrap items-center gap-2.5" aria-label={$_t("Pages")}>
    <Button disabled={page <= 1} onclick={() => go(page - 1)}>{$_t("Previous")}</Button>
    <p class="px-1.5 text-sm text-muted tabular-nums" role="status">
      {$_t("Page {page} of {pages}", { values: { page, pages } })}
    </p>
    <Button disabled={page >= pages} onclick={() => go(page + 1)}>{$_t("Next")}</Button>
  </nav>
{/if}
