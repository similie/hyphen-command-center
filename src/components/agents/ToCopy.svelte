<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button, Field } from "$components/ui";
  import { _t, copyToClipboard, t } from "$lib";
  /** Something to paste elsewhere. */
  let {
    label,
    value,
    hint = "",
  }: { label: string; value: string; hint?: string } = $props();
  const copy = () => copyToClipboard(value, () => Toast.success(t("Copied"), 3000));
</script>

<Field {label} {hint}>
  {#snippet children(field)}
    <div class="flex gap-2.5">
      <input
        {...field}
        class="control min-w-0 flex-1 font-mono text-[13px]"
        readonly
        {value}
        onfocus={(event) => event.currentTarget.select()}
      />
      <Button onclick={copy}
        >{$_t("Copy")}<span class="sr-only">&nbsp;{label}</span></Button
      >
    </div>
  {/snippet}
</Field>
