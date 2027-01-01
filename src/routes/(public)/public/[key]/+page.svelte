<script lang="ts">
  import { page } from "$app/state";
  import Look, { type Ask, type Line } from "$components/history/Look.svelte";
  import RangeBar from "$components/history/RangeBar.svelte";
  import { wordsFor } from "$lib/highlights";
  import type { Range } from "$lib/history";
  import { _t } from "$lib/i18n";
  import { isOld, type ShownPage, type ShownReading } from "$lib/public-page";
  import { readTheme } from "$lib/theme";
  import { ago, offsetIn } from "$lib/time-zones";
  import { onMount } from "svelte";
  import { locale } from "svelte-i18n";
  /** What a device measures, for people without an account. Nothing here leads into Command Center. */
  let { data }: { data: { shown: ShownPage; now: number } } = $props();
  const id = $props.id();

  let newer = $state.raw<ShownPage>();
  const shown = $derived(newer ?? data.shown);
  let now = $state(data.now);
  let closed = $state(false);
  let away = $state(false);

  const language = $derived($locale ?? undefined);
  const charts = $derived(shown.readings.filter(({ show }) => show !== "number"));
  const numbers = $derived(shown.readings.filter(({ show }) => show === "number"));

  let range = $state<Range>("day");
  let on = $state<string>();
  let around = $state.raw<{ before: string | null; after: string | null }>();
  let busy = $state<Record<string, boolean>>({});

  const address = (what: string) => `/public/${page.params.key}/${what}`;
  const askFor = async (path: string) => {
    const answer = await fetch(path);
    if (answer.status === 404) closed = true;
    if (!answer.ok) throw new Error(`The answer was ${answer.status}`);
    return answer.json();
  };
  const ask: Ask = ({ reading, range, on }) =>
    askFor(
      `${address("history")}?${new URLSearchParams({ reading, range, ...(on && { on }) })}`,
    );

  const EVERY = 60_000;
  onMount(() => {
    readTheme();
    now = Date.now();
    let asked = Date.now();
    const look = async () => {
      now = Date.now();
      // A phone in a pocket doesn't need to ask.
      if (document.hidden || closed || Date.now() - asked < EVERY) return;
      asked = Date.now();
      try {
        newer = await askFor(address("now"));
        away = false;
      } catch {
        away = !closed;
      }
    };
    const timer = setInterval(look, EVERY / 6);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  });

  const lineOf = ({ name, ...one }: ShownReading): Line => ({
    key: one.id,
    reading: { ...one, label: name },
    ask,
    newest:
      one.at !== null && one.at !== firstAt.get(one.id)
        ? { at: one.at, value: one.value }
        : undefined,
  });
  const says = (one: ShownReading) =>
    one.value !== null
      ? wordsFor(one, null, language).words(one.value)
      : one.at === null
        ? $_t("Not measured lately")
        : $_t("No reading");
  const moment = (at: number) =>
    new Intl.DateTimeFormat(language, {
      timeZone: shown.zone,
      weekday: "long",
      day: "numeric",
      month: "long",
      // Without it, a year ago looks like last week.
      ...(now - at > 300 * 86_400_000 && { year: "numeric" }),
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(at);
  /** The graph has these already. */
  const firstAt = new Map(data.shown.readings.map(({ id, at }) => [id, at]));
</script>

<svelte:head>
  <title>{shown.title}</title>
  <meta name="robots" content="noindex, nofollow" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content={shown.title} />
  {#if shown.about}
    <meta name="description" content={shown.about} />
    <meta property="og:description" content={shown.about} />
  {/if}
</svelte:head>

{#snippet value(one: ShownReading)}
  <p
    class="font-medium {one.value === null
      ? 'text-xl text-muted'
      : 'text-[40px]/[1.1] tracking-tight'}"
  >
    {says(one)}
  </p>
  {#if isOld(one, shown.heard)}
    <p class="mt-1 text-[13px]/5 text-muted">{ago(one.at!, now, language)}</p>
  {/if}
{/snippet}

<main class="mx-auto grid max-w-[760px] gap-5 px-4 py-6 min-[480px]:py-10">
  <header class="grid gap-2">
    <h1 class="break-words">{shown.title}</h1>
    {#if shown.about}
      <p class="max-w-[62ch] break-words whitespace-pre-line">{shown.about}</p>
    {/if}
    <p class="text-muted" aria-live="polite">
      {#if closed}
        {$_t("This page was closed. What you see is the last that came in.")}
      {:else if shown.heard === null}
        {$_t("Nothing was measured here yet.")}
      {:else if shown.silent}
        {$_t("Nothing came in since {moment}. These are the last values.", {
          values: { moment: moment(shown.heard) },
        })}
      {:else}
        <span class="mr-1.5 inline-block size-2 rounded-full bg-on" aria-hidden="true"
        ></span>{$_t("Last heard {ago}", {
          values: { ago: ago(shown.heard, now, language) },
        })}
      {/if}
      {#if away}
        <span class="block"
          >{$_t("There is no connection right now. This page goes on by itself.")}</span
        >
      {/if}
    </p>
  </header>

  {#if numbers.length}
    <dl class="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4 rounded-xl border border-hairline bg-raised p-4">
      {#each numbers as one (one.id)}
        <div>
          <dt class="text-sm text-muted">{one.name}</dt>
          <dd class="text-xl font-medium">{says(one)}</dd>
          {#if isOld(one, shown.heard)}
            <dd class="text-[13px]/5 text-muted">{ago(one.at!, now, language)}</dd>
          {/if}
        </div>
      {/each}
    </dl>
  {/if}

  {#if charts.length}
    <div class="sticky top-0 z-20 -mx-4 border-b border-hairline bg-ground px-4 py-2.5">
      <RangeBar
        bind:range
        bind:on
        {around}
        busy={charts.every((one) => busy[one.id] ?? true)}
        controls={id}
      />
    </div>
    <div {id} class="grid gap-5">
      {#each charts as one (one.id)}
        <section
          class="min-w-0 rounded-xl border border-hairline bg-raised p-4"
          aria-labelledby="{id}-{one.id}"
        >
          <h2 id="{id}-{one.id}" class="text-base! font-medium! tracking-normal!">
            {one.name}
          </h2>
          {@render value(one)}
          <div class="mt-4">
            <Look
              lines={[lineOf(one)]}
              {range}
              {on}
              bind:busy={() => busy[one.id] ?? true, (is) => (busy[one.id] = is)}
              onlook={(found) => (around = found)}
            />
          </div>
        </section>
      {/each}
    </div>
  {/if}

  <footer class="text-[13px]/5 text-muted">
    {$_t("Times are those of the place, {zone}.", {
      values: { zone: offsetIn(shown.zone, now) },
    })}
  </footer>
</main>
