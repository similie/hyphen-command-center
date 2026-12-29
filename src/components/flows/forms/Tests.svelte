<script lang="ts" module>
  export type Test = { value: string; is: string; than?: unknown };
  export type Asked = { match?: string; tests?: Test[] };
</script>

<script lang="ts">
  import { Button } from "$components/ui";
  import { _t } from "$lib";
  import { ALONE, QUESTIONS } from "$lib/flows/kinds";
  import { useStudio } from "$lib/flows/studio.svelte";
  import Remove from "../Remove.svelte";
  import ValueField from "../ValueField.svelte";
  /** Questions about a message. */
  let {
    step,
    asked,
    onchange,
  }: {
    step: string;
    asked: Asked;
    onchange: (next: Asked, what?: string) => void;
  } = $props();
  const studio = useStudio();
  const tests = $derived(asked.tests ?? []);
  const set = (tests: Test[], what?: string) => onchange({ tests }, what);
  const listOf = (than: unknown) => (Array.isArray(than) ? than.join(", ") : than);
</script>

{#if tests.length > 1}
  <select
    class="control"
    aria-label={$_t("All or any")}
    disabled={!studio.editable}
    value={asked.match ?? "all"}
    onchange={(event) => onchange({ match: event.currentTarget.value })}
  >
    <option value="all">{$_t("All of these are true")}</option>
    <option value="any">{$_t("At least one of these is true")}</option>
  </select>
{/if}
{#each tests as test, i (i)}
  {@const change = (next: Partial<Test>, what: string) =>
    set(tests.with(i, { ...test, ...next }), `test ${i} ${what}`)}
  <fieldset class="grid min-w-0 gap-2.5 rounded-lg border border-hairline p-3">
    <legend class="sr-only"
      >{$_t("Question {number}", { values: { number: i + 1 } })}</legend
    >
    <ValueField
      {step}
      label={$_t("Value")}
      value={test.value}
      onchange={(value) => change({ value: value as string }, "value")}
    />
    <div class="flex items-center gap-1">
      <select
        class="control min-w-0 flex-1"
        aria-label={$_t("Question")}
        disabled={!studio.editable}
        value={test.is}
        onchange={(event) => {
          const is = event.currentTarget.value;
          const than = is === "one_of" ? test.than : listOf(test.than);
          change({ is, than: ALONE.includes(is) ? undefined : than }, "is");
        }}
      >
        {#each Object.entries(QUESTIONS) as [is, words] (is)}
          <option value={is}>{$_t(words)}</option>
        {/each}
      </select>
      {#if studio.editable && tests.length > 1}
        <Remove
          label={$_t("Remove question {number}", { values: { number: i + 1 } })}
          onclick={() => set(tests.toSpliced(i, 1))}
        />
      {/if}
    </div>
    {#if test.is === "one_of"}
      <input
        class="control"
        aria-label={$_t("Values, with commas between them")}
        placeholder={$_t("Values, with commas between them")}
        readonly={!studio.editable}
        value={listOf(test.than) ?? ""}
        onchange={(event) =>
          change(
            { than: event.currentTarget.value.split(",").map((one) => one.trim()).filter(Boolean) },
            "than",
          )}
      />
    {:else if !ALONE.includes(test.is)}
      <ValueField
        {step}
        label={$_t("Compared with")}
        value={test.than ?? ""}
        onchange={(than) => change({ than }, "than")}
      />
    {/if}
  </fieldset>
{/each}
{#if studio.editable}
  <div>
    <Button onclick={() => set([...tests, { value: "", is: "equal" }])}
      >{$_t("Add a question")}</Button
    >
  </div>
{/if}
