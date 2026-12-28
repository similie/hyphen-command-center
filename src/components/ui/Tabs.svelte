<script lang="ts">
  /**
   * Tabs with an address are links, and the address says which is current.
   * Tabs without one switch a part of the page; the arrow keys move between them.
   */
  type Tab = { label: string; href?: string; value?: string };
  let {
    tabs,
    label,
    current = $bindable(""),
    panel,
  }: {
    tabs: Tab[];
    /** What these tabs are for, read by a screen reader. */
    label: string;
    current?: string;
    /** The id of the element the tabs switch. */
    panel?: string;
  } = $props();

  const links = $derived(tabs.every((tab) => tab.href));
  const look =
    "inline-flex min-h-11 flex-none items-center border-b-2 whitespace-nowrap text-sm font-medium no-underline";
  const lookFor = (selected: boolean) =>
    `${look} ${selected ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`;

  let list = $state<HTMLElement>();
  const move = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const now = tabs.findIndex((tab) => tab.value === current);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? tabs.length - 1
          : step && (now + step + tabs.length) % tabs.length;
    if (next === undefined) return;
    event.preventDefault();
    current = tabs[next].value ?? "";
    list?.querySelectorAll<HTMLElement>("[role=tab]")[next]?.focus();
  };
</script>

{#if links}
  <nav
    aria-label={label}
    data-scroll
    class="flex gap-[22px] overflow-x-auto border-b border-hairline"
  >
    {#each tabs as tab (tab.href)}
      <a
        href={tab.href}
        class={lookFor(tab.href === current)}
        aria-current={tab.href === current ? "page" : undefined}>{tab.label}</a
      >
    {/each}
  </nav>
{:else}
  <div
    bind:this={list}
    role="tablist"
    tabindex="-1"
    aria-label={label}
    data-scroll
    class="flex gap-[22px] overflow-x-auto border-b border-hairline"
    onkeydown={move}
  >
    {#each tabs as tab (tab.value)}
      <button
        type="button"
        role="tab"
        aria-selected={tab.value === current}
        aria-controls={panel}
        tabindex={tab.value === current ? 0 : -1}
        class={lookFor(tab.value === current)}
        onclick={() => (current = tab.value ?? "")}>{tab.label}</button
      >
    {/each}
  </div>
{/if}
