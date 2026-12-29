<script lang="ts">
  import { _t } from "$lib";
  import { START, stepOf } from "$lib/flows/drawing";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { nameOf, problemWords } from "$lib/flows/words";
  /** What still has to be filled in. It takes you there. */
  const studio = useStudio();
  const problems = $derived(studio.check.problems);
  const warnings = $derived(studio.check.warnings);
  const empty = $derived(!studio.shown.steps.length);
  const title = $derived.by(() => {
    if (studio.looking)
      return $_t("Version {number}", { values: { number: studio.looking.number } });
    if (empty) return $_t("Add the first step");
    if (!studio.checked) return $_t("Checking");
    if (problems.length)
      return $_t("{count, plural, one {# thing} other {# things}} left to do", {
        values: { count: problems.length },
      });
    return studio.changed ? $_t("Ready to publish") : $_t("This is what runs");
  });
  const about = $derived.by(() => {
    if (studio.looking)
      return $_t("You can look at it, but not change it. Choose a step to see its settings.");
    if (empty)
      return $_t("A message from a device comes in on the left. Press + next to it, and choose what happens with it.");
    if (!studio.checked || problems.length) return "";
    if (studio.changed)
      return $_t("Everything is filled in. Messages go through it after you publish it.");
    return studio.flow.enabled
      ? $_t("Messages go through this flow as you see it here.")
      : $_t("The flow is off, so no messages go through it now.");
  });
</script>

{#snippet list(which: typeof problems)}
  <ul class="grid gap-1.5">
    {#each which as problem, i (i)}
      {@const { step } = problem}
      <li>
        {#if step && (step === START || stepOf(studio.shown, step))}
          <button
            type="button"
            class="block w-full rounded-lg border border-hairline px-3 py-2 text-left hover:border-border-strong"
            onclick={() => studio.open(step)}
          >
            <span class="block text-sm/5 font-medium">{nameOf(studio.shown, step)}</span>
            <span class="block text-[13px]/5 text-warn">{problemWords(problem)}</span>
          </button>
        {:else}
          <p class="text-[13px]/5 text-warn">{problemWords(problem)}</p>
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

<div class="grid gap-1">
  <h2 tabindex="-1" data-settings class="outline-none">{title}</h2>
  {#if about}<p class="text-[13px]/5 text-muted">{about}</p>{/if}
</div>
{#if !studio.looking && !empty}
  {#if problems.length}{@render list(problems)}{/if}
  {#if warnings.length}
    <div class="grid gap-1.5">
      <h3 class="text-[13px]/5! font-normal! text-muted">
        {$_t("Look at this too")}
      </h3>
      {@render list(warnings)}
    </div>
  {/if}
{/if}
