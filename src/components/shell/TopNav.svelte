<script lang="ts">
  import { page } from "$app/state";
  import { _t, siteUser } from "$lib";
  import { currentLink, linksFor } from "$lib/navigation";
  import AccountMenu from "./AccountMenu.svelte";
  import FindDevice from "./FindDevice.svelte";
  import LiveCount from "./LiveCount.svelte";
  import SiteName from "./SiteName.svelte";

  const user = $derived($siteUser ?? page.data.session?.user);
  const links = $derived(linksFor(user?.role));
  const current = $derived(currentLink(page.url.pathname));
</script>

<a
  href="#main-body-content"
  class="fixed top-2 left-2 z-30 -translate-y-20 rounded-lg bg-brand px-4 py-2.5 font-medium text-on-brand focus:translate-y-0"
  >{$_t("Skip to the page")}</a
>
<header
  class="sticky top-0 z-20 flex flex-none flex-wrap items-center gap-x-5 border-b border-hairline bg-raised px-5 pt-1.5 xl:min-h-[58px] xl:flex-nowrap xl:gap-x-7 xl:pt-0"
>
  <SiteName />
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
