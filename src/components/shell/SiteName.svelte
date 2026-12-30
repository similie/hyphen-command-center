<script lang="ts">
  import { _t, siteConfig } from "$lib";
  import { isOwnLogo } from "$lib/site-settings";
  import HyphenMark from "./HyphenMark.svelte";
  // The logo of an install that set its own.
  const logos = $derived($siteConfig?.logos);
  const theirs = $derived(isOwnLogo(logos?.nav) ? logos.nav : "");
  const theirsAtNight = $derived(
    isOwnLogo(logos?.darkNav) ? logos.darkNav : theirs,
  );
</script>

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
    class="text-[15px]/none font-normal tracking-normal text-muted max-[480px]:hidden xl:max-[1400px]:hidden"
    >{$_t("Command Center")}</span
  >
</a>
