<script lang="ts" module>
  export type Choice = {
    value: string;
    label: string;
    /** The newest value, or what it is. */
    detail?: string;
    /** A name that a machine wrote. */
    code?: boolean;
  };
  export type ChoiceGroup = { title: string; choices: Choice[] };
</script>

<script lang="ts">
  import { _t } from "$lib";
  import { onMount } from "svelte";
  /** A list to choose from, right below the field that asked for it. */
  let {
    groups,
    empty,
    onpick,
    onclose,
  }: {
    groups: ChoiceGroup[];
    /** Why there is nothing to choose from. */
    empty: string;
    onpick: (value: string) => void;
    onclose: () => void;
  } = $props();

  let search = $state("");
  let input = $state<HTMLInputElement>();
  let list = $state<HTMLElement>();
  onMount(() => input?.focus());

  const fits = ({ label, detail = "" }: Choice) =>
    `${label} ${detail}`.toLowerCase().includes(search.trim().toLowerCase());
  const shown = $derived(
    groups
      .map(({ title, choices }) => ({ title, choices: choices.filter(fits) }))
      .filter(({ choices }) => choices.length),
  );
  /** The arrow keys go through the list, from the search field on. */
  const key = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      event.preventDefault();
      return onclose();
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step || !list) return;
    event.preventDefault();
    const all = [...list.querySelectorAll<HTMLElement>("button")];
    const next = all.indexOf(document.activeElement as HTMLElement) + step;
    (next < 0 ? input : all[Math.min(next, all.length - 1)])?.focus();
  };
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="overflow-hidden rounded-lg border border-border-strong bg-raised"
  onkeydown={key}
>
  <input
    bind:this={input}
    bind:value={search}
    type="search"
    class="control rounded-none! border-0! border-b! border-hairline!"
    placeholder={$_t("Search")}
    aria-label={$_t("Search")}
    autocapitalize="off"
    spellcheck="false"
    onkeydown={(event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      const [first] = shown;
      if (first) onpick(first.choices[0].value);
    }}
  />
  <div bind:this={list} class="max-h-72 overflow-y-auto p-1.5" data-scroll>
    {#each shown as { title, choices } (title)}
      <p class="px-2 pt-2 pb-1 text-[13px]/5 text-muted">{title}</p>
      <ul>
        {#each choices as { value, label, detail, code } (value)}
          <li>
            <button
              type="button"
              class="flex min-h-9 w-full items-center justify-between gap-3 rounded-md px-2 py-1 text-left text-sm hover:bg-tint"
              onclick={() => onpick(value)}
            >
              <span
                class="min-w-0 truncate {code ? 'font-mono text-[13px]' : ''}"
                >{label}</span
              >
              {#if detail}<span
                  class="max-w-[45%] flex-none truncate text-[13px] text-muted"
                  >{detail}</span
                >{/if}
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="px-2 py-3 text-[13px]/5 text-muted">
        {search && groups.length ? $_t("Nothing has this name.") : empty}
      </p>
    {/each}
  </div>
</div>
