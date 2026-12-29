<script lang="ts">
  import { Button } from "../ui";
  import { _t } from "$lib/i18n";
  import type { FieldVisit } from "../visit.svelte";
  let { visit }: { visit: FieldVisit } = $props();
  const time = new Intl.DateTimeFormat(undefined, { timeStyle: "medium" });
  const text = $derived(
    visit.lines.map(({ at, line }) => `${time.format(at)}  ${line}`).join("\n"),
  );
  let box = $state<HTMLElement>();
  let copied = $state(false);
  $effect(() => {
    void text;
    if (box) box.scrollTop = box.scrollHeight;
  });
  const copy = async () => {
    await navigator.clipboard?.writeText(text).catch(() => {});
    copied = true;
    setTimeout(() => (copied = false), 2000);
  };
</script>

<div class="flex items-center justify-between gap-3">
  <h1 tabindex="-1" class="outline-none!">{$_t("Log")}</h1>
  <Button class="big" onclick={() => (visit.paused = !visit.paused)}
    >{visit.paused ? $_t("Resume") : $_t("Pause")}</Button
  >
</div>
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<pre
  bind:this={box}
  tabindex="0"
  aria-label={$_t("What the device says right now")}
  class="h-[min(52dvh,390px)] overflow-y-auto rounded-xl border border-hairline bg-raised p-3.5 text-[13px]/5 break-words whitespace-pre-wrap">{text ||
    $_t("Waiting for the device to say something")}</pre>
<Button class="big" disabled={!text} onclick={copy}
  >{copied ? $_t("Copied") : $_t("Copy the log")}</Button
>
