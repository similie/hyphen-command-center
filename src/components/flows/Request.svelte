<script lang="ts">
  import type { FlowRequest } from "$lib";
  import { _t } from "$lib";
  import Json from "./Json.svelte";
  /** What would go to another system. Keys are never in it. */
  let { request }: { request: FlowRequest } = $props();
  const parsed = (text: string): unknown => {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  };
</script>

<div class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
  {#if request.kind === "request"}
    <p class="text-[13px]/5">
      <span class="text-muted">{request.method}</span>
      <code class="break-all">{request.url}</code>
    </p>
    {#if request.body !== undefined}
      <Json title={$_t("The message in it")} value={parsed(request.body)} />
    {/if}
    <Json title={$_t("Headers")} value={request.headers} open={false} />
  {:else if request.kind === "publish"}
    <p class="text-[13px]/5">
      <span class="text-muted">{$_t("Topic")}</span>
      <code class="break-all">{request.topic}</code>
    </p>
    <Json title={$_t("The message in it")} value={parsed(request.message)} />
  {:else}
    <Json title={$_t("What the service gets")} value={request.values} />
  {/if}
</div>
