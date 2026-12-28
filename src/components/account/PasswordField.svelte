<script lang="ts">
  import { Field } from "$components/ui";
  import { _t } from "$lib/i18n";
  import { MIN_PASSWORD_LENGTH } from "$lib/utils/security";
  /** A password that can be shown. A new one says when it is long enough. */
  let {
    value = $bindable(""),
    label,
    fresh = false,
    error = "",
    disabled = false,
  }: {
    value?: string;
    label: string;
    /** For choosing a new password instead of typing one that exists. */
    fresh?: boolean;
    error?: string;
    disabled?: boolean;
  } = $props();
  let shown = $state(false);
  const met = $derived(value.length >= MIN_PASSWORD_LENGTH);
</script>

<div class="grid gap-2">
  <Field {label} {error}>
    {#snippet children(field)}
      <div class="relative">
        <input
          {...field}
          type={shown ? "text" : "password"}
          name="password"
          class="control pr-20!"
          autocomplete={fresh ? "new-password" : "current-password"}
          minlength={fresh ? MIN_PASSWORD_LENGTH : undefined}
          required
          {disabled}
          bind:value
        />
        <button
          type="button"
          class="absolute inset-y-0 right-0 min-w-11 px-3 text-sm font-medium text-ink underline decoration-border-strong underline-offset-4 hover:decoration-ink"
          aria-pressed={shown}
          aria-label={$_t("Show the password")}
          onclick={() => (shown = !shown)}
          >{shown ? $_t("Hide") : $_t("Show")}</button
        >
      </div>
    {/snippet}
  </Field>
  {#if fresh}
    <p class="flex items-center gap-2 text-[13px]/5 text-muted">
      <span
        aria-hidden="true"
        class="size-[7px] rounded-full border {met
          ? 'border-on bg-on'
          : 'border-border-strong'}"
      ></span>
      {$_t("At least {count} characters", {
        values: { count: MIN_PASSWORD_LENGTH },
      })}
    </p>
  {/if}
</div>
