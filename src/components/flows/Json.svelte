<script lang="ts">
  import { _t } from "$lib";
  /** A value as people read it. What is different from before stands out. */
  let {
    title,
    value,
    before,
    open = true,
  }: {
    title: string;
    value: unknown;
    before?: { value: unknown };
    open?: boolean;
  } = $props();

  const linesOf = (one: unknown) =>
    (typeof one === "string" ? one : (JSON.stringify(one, null, 2) ?? "")).split("\n");
  /** A comma at the end only says that more follows. */
  const tidy = (line: string) => line.replace(/,$/, "");
  const known = $derived(before && new Set(linesOf(before.value).map(tidy)));
  const lines = $derived(
    linesOf(value).map((line) => ({ line, fresh: !!known && !known.has(tidy(line)) })),
  );
</script>

<details {open} class="min-w-0">
  <summary class="min-h-6 cursor-pointer text-[13px]/6 text-muted">{title}</summary>
  <!-- A long one scrolls here, so it has to be reachable by keyboard. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <pre
    class="mt-1.5 max-h-[300px] overflow-auto rounded-lg border border-hairline bg-surface py-2 text-[13px]/5"
    tabindex="0"
    role="region"
    aria-label={title}
    data-scroll>{#each lines as { line, fresh }, i (i)}<span
        class="block min-w-fit px-3 {fresh ? 'bg-on/15' : ''}"
        >{line || " "}{#if fresh}<span class="sr-only">&nbsp;({$_t("new")})</span
          >{/if}</span
      >{/each}</pre>
</details>
