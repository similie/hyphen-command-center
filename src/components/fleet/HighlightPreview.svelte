<script lang="ts">
  import { Panel } from "$components/ui";
  import { _t, type IHighlight, type LatestReading } from "$lib";
  import type { Examples } from "$lib/examples.svelte";
  import { readingsOf, type Reading } from "$lib/highlights";
  import ReadingChart from "./ReadingChart.svelte";
  import ReadingValue from "./ReadingValue.svelte";
  /** How a device will show this highlight, from what it really sent. */
  let {
    examples,
    example,
  }: {
    examples: Examples;
    example?: { highlight: IHighlight; one: LatestReading; reading: Reading };
  } = $props();

  const from = $derived(
    example && example.reading.show !== "number"
      ? String(example.one.device.id)
      : undefined,
  );
  $effect(() => {
    if (from) examples.readDay(from);
  });
  const day = $derived(from ? examples.day(from) : undefined);
  const points = $derived(
    example && day
      ? day.messages.map(({ at, content }) => ({
          at,
          value:
            readingsOf(example.one, [example.highlight], content).find(
              ({ id }) => id === example.reading.id,
            )?.value ?? null,
        }))
      : [],
  );
</script>

<Panel title={$_t("Preview")}>
  {#snippet aside()}
    {#if example}
      <span class="text-[13px]/5 text-muted"
        >{$_t("Latest from {name}", {
          values: { name: example.one.device.name },
        })}</span
      >
    {/if}
  {/snippet}
  {#if example}
    <p class="text-[13px]/5 text-muted">{example.reading.label}</p>
    <p
      class="mt-1 mb-4 font-medium {example.reading.state === 'ok'
        ? 'text-[34px]/[1.15] tracking-tight'
        : 'text-xl'}"
    >
      <ReadingValue reading={example.reading} asSet />
    </p>
    {#if day}
      <ReadingChart
        {points}
        reading={example.reading}
        from={day.from}
        to={day.to}
        asSet
      />
    {/if}
  {:else}
    <p class="text-muted">
      {$_t("It shows here as soon as one of these devices has sent it.")}
    </p>
  {/if}
</Panel>
