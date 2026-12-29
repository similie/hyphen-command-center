<script lang="ts">
  import { Button, Choices } from "$components/ui";
  import { _t, type FlowStep } from "$lib";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { outWords } from "$lib/flows/words";
  import Remove from "../Remove.svelte";
  import Tests, { type Asked } from "./Tests.svelte";
  /** Several ways out, each with its own questions. */
  let { step }: { step: FlowStep } = $props();

  type Path = Asked & { id: string; title?: string };
  const studio = useStudio();
  const paths = $derived((step.settings.paths ?? []) as Path[]);
  const set = (paths: Path[], what?: string) => studio.set(step.id, { paths }, what);
  /** Not one that was there before: its wire is gone too. */
  const add = () => {
    const numbers = paths.map(({ id }) => Number(/\d+$/.exec(id)?.[0] ?? 0));
    const id = `path-${Math.max(0, ...numbers) + 1}`;
    set([...paths, { id, match: "all", tests: [{ value: "", is: "equal" }] }]);
  };
</script>

<Choices
  legend={$_t("When several paths fit")}
  disabled={!studio.editable}
  value={(step.settings.take as string) ?? "first"}
  choices={[
    { value: "first", label: $_t("Take the first one") },
    { value: "every", label: $_t("Take all of them") },
  ]}
  inRow
  onchange={(take) => studio.set(step.id, { take })}
/>
{#each paths as path, i (path.id)}
  {@const change = (next: Partial<Path>, what?: string) =>
    set(paths.with(i, { ...path, ...next }), what && `${path.id} ${what}`)}
  <section class="grid min-w-0 gap-2.5 border-t border-hairline pt-4">
    <div class="flex gap-1">
      <input
        class="control min-w-0 flex-1"
        aria-label={$_t("Name of the path")}
        placeholder={outWords({ ...step, settings: { paths: paths.map(({ id }) => ({ id })) } }, path.id)}
        maxlength="40"
        readonly={!studio.editable}
        value={path.title ?? ""}
        oninput={(event) => change({ title: event.currentTarget.value }, "title")}
      />
      {#if studio.editable && paths.length > 1}
        <Remove
          label={$_t("Remove {name}", { values: { name: outWords(step, path.id) } })}
          onclick={() => set(paths.toSpliced(i, 1))}
        />
      {/if}
    </div>
    <Tests step={step.id} asked={path} onchange={change} />
  </section>
{/each}
{#if studio.editable}
  <div class="border-t border-hairline pt-4">
    <Button onclick={add}>{$_t("Add a path")}</Button>
  </div>
{/if}
<p class="text-[13px]/5 text-muted">
  {$_t("A message that fits none of them goes out at \"Otherwise\".")}
</p>
