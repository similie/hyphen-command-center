<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";

  /** One main button on a view. "text" is a small underlined one, for use in rows. */
  type Kind = "main" | "plain" | "destructive" | "text";
  let {
    kind = "plain",
    href,
    busy = false,
    disabled = false,
    type = "button",
    class: className = "",
    children,
    ...rest
  }: Omit<HTMLButtonAttributes, "class" | "type"> & {
    kind?: Kind;
    href?: string;
    busy?: boolean;
    type?: "button" | "submit" | "reset";
    class?: string;
    children: Snippet;
  } = $props();

  const shape =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-medium whitespace-nowrap no-underline transition-colors";
  const looks: Record<Kind, string> = {
    main: `${shape} border-brand bg-brand text-on-brand hover:brightness-110`,
    plain: `${shape} border-hairline bg-raised text-ink hover:border-border-strong`,
    destructive: `${shape} border-offline bg-transparent text-offline hover:bg-offline/10`,
    text: "inline-flex min-h-8 min-w-6 items-center text-[13px]/5 font-medium text-ink underline decoration-border-strong underline-offset-4 hover:decoration-ink",
  };
  const looksOff = "disabled:cursor-not-allowed disabled:opacity-45";
</script>

{#if href}
  <a {href} class="{looks[kind]} {className}">{@render children()}</a>
{:else}
  <button
    {...rest}
    {type}
    disabled={disabled || busy}
    aria-busy={busy || undefined}
    class="{looks[kind]} {looksOff} {className}"
  >
    {@render children()}
  </button>
{/if}
