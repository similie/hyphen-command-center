<script lang="ts">
  import { page } from "$app/state";
  import Button from "$components/ui/Button.svelte";
  import { _t } from "$lib/i18n";
  const gone = $derived(page.status === 404);
</script>

<svelte:head>
  <title>{gone ? $_t("This page isn't there") : $_t("This page can't be shown now")}</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="mx-auto grid max-w-[760px] justify-items-start gap-3 px-4 py-10">
  <h1>{gone ? $_t("This page isn't there") : $_t("This page can't be shown now")}</h1>
  {#if gone}
    <p class="max-w-[62ch]">
      {$_t("It was closed, or it has a new link. Ask the people who gave you this one.")}
    </p>
  {:else}
    <p>{$_t("Try again in a moment.")}</p>
    <Button onclick={() => location.reload()}>{$_t("Try again")}</Button>
  {/if}
</main>
