<script lang="ts">
  import { page } from "$app/state";
  import { _t, siteConfig, siteUser } from "$lib";
  import { currentLink, linksFor } from "$lib/navigation";
  import AccountMenu from "./AccountMenu.svelte";
  import FindDevice from "./FindDevice.svelte";
  import HyphenMark from "./HyphenMark.svelte";
  import LiveCount from "./LiveCount.svelte";

  const user = $derived($siteUser ?? page.data.session?.user);
  const links = $derived(linksFor(user?.role));
  const current = $derived(currentLink(page.url.pathname));
  // The logo of an install that set its own. These two came with the old look.
  const theirs = $derived.by(() => {
    const nav = $siteConfig?.logos?.nav;
    return nav && !nav.startsWith("/similie-sm") ? nav : "";
  });
  const theirsAtNight = $derived($siteConfig?.logos?.darkNav || theirs);
</script>

<a
  href="#main-body-content"
  class="fixed top-2 left-2 z-30 -translate-y-20 rounded-lg bg-brand px-4 py-2.5 font-medium text-on-brand focus:translate-y-0"
  >{$_t("Skip to the page")}</a
>
<header
  class="sticky top-0 z-20 flex flex-none flex-wrap items-center gap-x-5 border-b border-hairline bg-raised px-5 pt-1.5 xl:min-h-[58px] xl:flex-nowrap xl:gap-x-7 xl:pt-0"
>
  <a
    href="/"
    class="flex min-h-11 items-center gap-2.5 text-lg/none font-semibold tracking-[-0.03em] whitespace-nowrap no-underline"
  >
    {#if theirs}
      <img src={theirs} alt="" class="h-7 w-auto dark:hidden" />
      <img src={theirsAtNight} alt="" class="hidden h-7 w-auto dark:block" />
    {:else}
      <HyphenMark />
    {/if}
    {$siteConfig?.siteName || "Hyphen"}
    <span
      class="text-[15px]/none font-normal tracking-normal text-muted max-[480px]:hidden"
      >{$_t("Command Center")}</span
    >
  </a>
  {#if links.length}
    <nav
      aria-label={$_t("Main")}
      data-scroll
      class="order-3 flex min-h-11 w-full gap-[22px] self-stretch overflow-x-auto [scrollbar-width:none] xl:order-none xl:w-auto"
    >
      {#each links as link (link.href)}
        {@const here = link === current}
        <a
          href={link.href}
          aria-current={here ? "page" : undefined}
          class="flex flex-none items-center border-y-2 border-t-transparent text-sm font-medium whitespace-nowrap no-underline {here
            ? 'border-b-ink text-ink'
            : 'border-b-transparent text-muted hover:text-ink'}"
          >{$_t(link.label)}</a
        >
      {/each}
    </nav>
  {/if}
  <div class="ml-auto flex flex-none items-center gap-[18px]">
    {#if links.some((link) => link.href === "/devices")}
      <LiveCount />
      <FindDevice />
    {/if}
    <AccountMenu />
  </div>
</header>
