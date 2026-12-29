<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button, Choices, Dialog, Field, Message } from "$components/ui";
  import { _t, FlowModel, preferences, t, type PastPeriod } from "$lib";
  import { whyNot } from "$lib/editing.svelte";
  import { firstSends } from "$lib/flows/drawing";
  import { messageWords } from "$lib/flows/states";
  import { useStudio } from "$lib/flows/studio.svelte";
  import { nameOf, summaryOf } from "$lib/flows/words";
  import { ownTimeZone, zoneFor } from "$lib/time-zones";
  /** Stored messages of a period go through what runs now. */
  let { onclose }: { onclose: () => void } = $props();
  const studio = useStudio();
  const api = new FlowModel();
  const id = $derived(studio.flow.id as string);
  /** The steps behind these get their answers. */
  const sends = $derived(firstSends(studio.shown));

  // The field only knows a day and a time. They are the person's own, or UTC.
  const utc = $derived(zoneFor(undefined, $preferences.times) === "UTC");
  const DAY = 24 * 60 * 60 * 1000;
  const written = (at: number) => {
    const shift = utc ? 0 : new Date(at).getTimezoneOffset() * 60_000;
    return new Date(at - shift).toISOString().slice(0, 16);
  };
  const read = (text: string) => {
    const time = new Date(utc ? `${text}Z` : text);
    return Number.isFinite(+time) ? time : undefined;
  };
  let from = $state(written(Date.now() - DAY));
  let to = $state(written(Date.now()));
  let which = $state<"missed" | "all">("missed");
  let targets = $state(sends.map(({ id: step }) => step));

  const period = $derived.by((): PastPeriod | undefined => {
    const [begin, end] = [read(from), read(to)];
    if (!begin || !end || begin >= end || !targets.length) return undefined;
    return {
      from: begin.toISOString(),
      // The field has no seconds, and the last minute counts too.
      to: new Date(+end + 60_000).toISOString(),
      everything: which === "all",
      steps: [...targets],
    };
  });
  let count = $state.raw<Awaited<ReturnType<typeof api.countPast>>>();
  let problem = $state("");
  let busy = $state(false);
  let open = $state(true);
  let asked = 0;
  $effect(() => {
    const now = period;
    count = undefined;
    problem = "";
    const mine = ++asked;
    if (!now) return;
    const timer = setTimeout(async () => {
      try {
        const found = await api.countPast(id, now);
        if (mine === asked) count = found;
      } catch (error) {
        console.error("Error counting past messages:", error);
        if (mine === asked) problem = whyNot(error, t("The messages could not be counted. Try again in a moment."));
      }
    }, 300);
    return () => clearTimeout(timer);
  });
  const tooMany = $derived(!!count && count.messages > count.most);
  const forgotten = $derived(
    which === "missed" && !!count && !!period && Date.parse(period.from) < Date.now() - count.days * DAY,
  );
  const close = () => {
    open = false;
    onclose();
  };
  const send = async () => {
    if (!period) return;
    busy = true;
    problem = "";
    try {
      const { messages } = await api.sendPast(id, period);
      Toast.success(t("{messages} go through the flow now", { values: { messages: messageWords(messages) } }), 5000);
      void studio.live.look();
      close();
    } catch (error) {
      console.error("Error sending past messages:", error);
      problem = whyNot(error, t("Nothing was sent. Try again in a moment."));
    }
    busy = false;
  };
</script>

<Dialog bind:open keep wide title={$_t("Send past messages")} {onclose}>
  <div class="grid gap-5">
    <p class="text-sm/[22px]">
      {$_t("They go through the version that runs, the oldest first, with the time they came in. New messages don't wait for them.")}
    </p>
    <div class="grid gap-4 min-[620px]:grid-cols-2">
      <Field label={$_t("From")}>
        {#snippet children(attributes)}
          <input {...attributes} type="datetime-local" class="control" required bind:value={from} />
        {/snippet}
      </Field>
      <Field label={$_t("To")}>
        {#snippet children(attributes)}
          <input {...attributes} type="datetime-local" class="control" required bind:value={to} />
        {/snippet}
      </Field>
    </div>
    <p class="-mt-3 text-[13px]/5 text-muted">
      {$_t("Times are in {zone}.", { values: { zone: utc ? "UTC" : ownTimeZone().replaceAll("_", " ") } })}
    </p>
    <Choices
      legend={$_t("Which messages")}
      bind:value={which}
      choices={[
        {
          value: "missed",
          label: $_t("Only the ones this flow missed"),
          about: $_t("Such as while it was off, or before it was published."),
        },
        {
          value: "all",
          label: $_t("All of them"),
          about: sends.length > 1
            ? $_t("Also the ones that went through before. Good for a new destination: choose only that one below.")
            : $_t("Also the ones that went through before, so they can arrive twice."),
        },
      ]}
    />
    {#if sends.length > 1}
      <fieldset class="grid gap-2">
        <legend class="mb-1.5 text-[13px]/[18px] text-muted">{$_t("Where to")}</legend>
        {#each sends as step (step.id)}
          <label class="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-hairline px-3 py-2 hover:border-border-strong">
            <input
              type="checkbox"
              class="size-4 flex-none rounded border-border-strong bg-surface text-on"
              value={step.id}
              bind:group={targets}
            />
            <span class="min-w-0 text-[13px]/5">
              <span class="block font-medium">{nameOf(studio.shown, step.id)}</span>
              <span class="block break-words text-muted">{summaryOf(step, studio.around)}</span>
            </span>
          </label>
        {/each}
      </fieldset>
    {/if}
    {#if forgotten}
      <Message kind="warning" title={$_t("Some could arrive twice")}>
        {$_t("Hyphen remembers for {count} days what went through a flow. Older messages count as missed.", {
          values: { count: count?.days ?? "" },
        })}
      </Message>
    {/if}
    {#if problem}
      <Message kind="problem" title={$_t("That did not work")}>{problem}</Message>
    {/if}
    <p class="text-sm" role="status">
      {#if !targets.length}
        {$_t("Choose where they go.")}
      {:else if !period}
        {$_t("The start has to be before the end.")}
      {:else if tooMany}
        {$_t("These are {messages}. Choose a shorter period.", {
          values: { messages: messageWords(count!.messages) },
        })}
      {:else if count}
        {count.messages
          ? $_t("{messages} from {devices, plural, one {# device} other {# devices}}.", {
              values: { messages: messageWords(count.messages), devices: count.devices },
            })
          : $_t("There are no such messages in this period.")}
      {:else if !problem}
        {$_t("Counting")}
      {/if}
    </p>
  </div>
  {#snippet footer()}
    <Button onclick={close}>{$_t("Cancel")}</Button>
    <Button kind="main" {busy} disabled={!count?.messages || tooMany} onclick={send}
      >{count?.messages && !tooMany
        ? $_t("Send {messages}", { values: { messages: messageWords(count.messages) } })
        : $_t("Send")}</Button
    >
  {/snippet}
</Dialog>
