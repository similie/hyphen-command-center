<script lang="ts">
  let {
    label,
    hint = "",
    checked = $bindable(false),
    disabled = false,
    onchange,
  }: {
    label: string;
    hint?: string;
    checked?: boolean;
    disabled?: boolean;
    onchange?: (checked: boolean) => void;
  } = $props();
  const id = $props.id();
</script>

<label
  class="flex min-h-11 items-center justify-between gap-4 {disabled
    ? 'cursor-not-allowed opacity-45'
    : 'cursor-pointer'}"
>
  <span>
    <span class="block text-sm font-medium">{label}</span>
    {#if hint}
      <span id={id} class="block text-[13px]/5 text-muted">{hint}</span>
    {/if}
  </span>
  <span class="relative h-6 w-11 flex-none">
    <input
      type="checkbox"
      role="switch"
      class="peer absolute inset-0 size-full cursor-[inherit] opacity-0"
      bind:checked
      {disabled}
      aria-describedby={hint ? id : undefined}
      onchange={() => onchange?.(checked)}
    />
    <span
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 rounded-full border border-border-strong bg-surface transition-colors peer-checked:border-brand peer-checked:bg-brand peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-text after:absolute after:top-[3px] after:left-[3px] after:size-4 after:rounded-full after:bg-border-strong after:transition-transform peer-checked:after:translate-x-5 peer-checked:after:bg-on-brand"
    ></span>
  </span>
</label>
