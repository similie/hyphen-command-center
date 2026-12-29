<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button } from "$components/ui";
  import { _t, copyToClipboard, t } from "$lib";
  import { locale } from "svelte-i18n";
  /** One message as the device sent it. JSON gets its lines, anything else stays as it came. */
  let {
    topic,
    text,
    at,
    zone,
    class: className = "max-h-[360px]",
  }: {
    topic: string;
    text: string;
    at: number;
    /** The time zone to say the moment in. */
    zone: string;
    class?: string;
  } = $props();

  const full = $derived.by(() => {
    try {
      return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      return text;
    }
  });
  const moment = $derived(
    new Intl.DateTimeFormat($locale ?? undefined, {
      timeZone: zone,
      dateStyle: "medium",
      timeStyle: "medium",
    }).format(at),
  );
</script>

<div class="flex items-start justify-between gap-3">
  <p class="min-w-0 text-[13px]/5 text-muted">
    <code class="block break-all text-ink">{topic}</code>
    {moment}
  </p>
  <Button
    kind="text"
    onclick={() =>
      copyToClipboard(text, () => Toast.success(t("Copied"), 3000))}
    >{$_t("Copy")}</Button
  >
</div>
<!-- A long message scrolls here, so it has to be reachable by keyboard. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<pre
  class="mt-3 overflow-auto text-[13px]/5 break-words whitespace-pre-wrap {className}"
  tabindex="0"
  role="region"
  aria-label={$_t("The message")}
  data-scroll>{full}</pre>
