<script lang="ts">
  import type { Snippet } from "svelte";

  type Attributes = {
    id: string;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
  };
  /** A label, a control and what went wrong. Spread the attributes on the control and give it class="control". */
  let {
    label,
    hint = "",
    error = "",
    children,
  }: {
    label: string;
    hint?: string;
    error?: string;
    children: Snippet<[Attributes]>;
  } = $props();

  const id = $props.id();
  const about = $derived(
    [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" "),
  );
</script>

<div class="grid gap-1.5">
  <label for={id} class="text-[13px]/[18px] text-muted">{label}</label>
  {@render children({
    id,
    "aria-describedby": about || undefined,
    "aria-invalid": error ? true : undefined,
  })}
  {#if hint}<p id="{id}-hint" class="text-[13px]/5 text-muted">{hint}</p>{/if}
  {#if error}
    <p id="{id}-error" class="text-[13px]/5 text-offline" role="alert">
      {error}
    </p>
  {/if}
</div>
