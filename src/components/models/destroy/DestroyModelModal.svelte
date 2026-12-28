<script lang="ts">
  import { Button, Dialog } from "$components/ui";
  import { _t } from "$lib";
  import type { Snippet } from "svelte";
  let {
    open = $bindable(),
    title,
    body,
    model,
    onDestroy,
    onCancel,
    btnText,
    children,
  } = $props<{
    open: boolean;
    model?: any;
    onDestroy?: (model: any) => void;
    onCancel?: (model: any) => void;
    title?: string;
    body?: string;
    btnText?: string;
    children?: Snippet;
  }>();
</script>

<Dialog
  bind:open
  title={title || $_t("Delete this?")}
  onclose={() => onCancel?.(model)}
>
  <p>{body ? $_t(body) : $_t("Are you sure to delete this content?")}</p>
  {@render children?.()}
  {#snippet footer()}
    <Button
      onclick={() => {
        open = false;
        onCancel?.(model);
      }}>{$_t("Cancel")}</Button
    >
    <Button
      kind="destructive"
      onclick={() => {
        open = false;
        onDestroy?.(model);
      }}>{$_t(btnText || "Delete")}</Button
    >
  {/snippet}
</Dialog>
