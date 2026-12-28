<script lang="ts" generics="Value extends string | number">
  /** One of a few, each with a line about it. */
  let {
    legend,
    choices,
    value = $bindable(),
    disabled = false,
    inRow = false,
    onchange,
  }: {
    legend: string;
    choices: { value: Value; label: string; about?: string }[];
    value: Value;
    disabled?: boolean;
    /** Next to each other where there is room. */
    inRow?: boolean;
    onchange?: (value: Value) => void;
  } = $props();
  const id = $props.id();
</script>

<fieldset
  class="grid min-w-0 gap-2 {inRow
    ? 'min-[560px]:grid-cols-[repeat(auto-fit,minmax(0,1fr))]'
    : ''}"
  {disabled}
>
  <legend class="mb-1.5 text-[13px]/[18px] text-muted">{legend}</legend>
  {#each choices as choice (choice.value)}
    <label
      class="flex cursor-pointer items-start gap-3 rounded-lg border border-hairline px-3 py-2.5 hover:border-border-strong has-checked:border-ink has-checked:bg-tint has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
    >
      <input
        type="radio"
        name={id}
        value={choice.value}
        bind:group={value}
        onchange={() => onchange?.(choice.value)}
        class="mt-0.5 size-4 flex-none border-border-strong bg-surface text-on"
      />
      <span class="min-w-0 text-[13px]/5">
        <span class="block font-medium">{choice.label}</span>
        {#if choice.about}<span class="block break-words text-muted"
            >{choice.about}</span
          >{/if}
      </span>
    </label>
  {/each}
</fieldset>
