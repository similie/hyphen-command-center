<script lang="ts">
  import { Button, Message } from "$components/ui";
  import { _t, clock } from "$lib";
  import type { Problems } from "$lib/open-problems.svelte";
  import { said, TITLES } from "$lib/problems";
  import { locale } from "svelte-i18n";
  /** What stops this device from doing its job, on its own page. */
  let { problems }: { problems: Problems } = $props();
</script>

{#if problems.open.length}
  <div class="mb-5 grid gap-2.5">
    {#each problems.open as problem (problem.id)}
      {@const { text, values } = said(problem, $clock, $locale ?? undefined)}
      <Message kind="warning" title={$_t(TITLES[problem.kind])}>
        {$_t(text, { values })}{#if problem.takenName}.
          {$_t("{name} is on it.", { values: { name: problem.takenName } })}{/if}
        {#snippet actions()}
          <Button href="/events?problem={problem.id}">{$_t("See what to try")}</Button>
        {/snippet}
      </Message>
    {/each}
  </div>
{/if}
