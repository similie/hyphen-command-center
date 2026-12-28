<script lang="ts">
  import { page } from "$app/state";
  import { _t } from "$lib";
  import { LicenseAgreement, LicenseSimilie } from "$components/content";
  import { SimilieLogo } from "$components/branding";

  let agreement = $state(false);
  let license = $state(false);
  const item =
    "inline-flex min-h-8 items-center underline decoration-transparent underline-offset-4 hover:text-ink hover:decoration-border-strong";
</script>

{#if page.data.licenseAgreement}
  <LicenseAgreement
    bind:open={agreement}
    licenseAgreement={page.data.licenseAgreement}
    contentOnly
  />
{/if}
<LicenseSimilie bind:open={license} />

<footer
  class="flex flex-none flex-wrap items-center gap-x-[22px] gap-y-1 border-t border-hairline px-5 py-3 text-[13px] text-muted"
>
  <a class={item} href="https://similie.com" target="_blank" rel="noopener">
    <SimilieLogo height="16" width="24" overrideColor="currentColor,currentColor" />
    <span class="ml-2">{$_t("Open source by Similie")}</span>
  </a>
  <a
    class={item}
    href="https://github.com/similie/hyphen-command-center"
    target="_blank"
    rel="noopener">{$_t("Repository")}</a
  >
  <a class={item} href="/about">{$_t("About")}</a>
  {#if page.data.licenseAgreement}
    <button type="button" class={item} onclick={() => (agreement = true)}
      >{$_t("Usage agreement")}</button
    >
  {/if}
  <button type="button" class={item} onclick={() => (license = true)}
    >{$_t("License")}</button
  >
  <a
    class={item}
    href="https://www.facebook.com/similie.org"
    target="_blank"
    rel="noopener">{$_t("Facebook")}</a
  >
  <a
    class={item}
    href="https://www.linkedin.com/company/similie"
    target="_blank"
    rel="noopener">{$_t("LinkedIn")}</a
  >
</footer>
