<script lang="ts">
  import { Button, Field, Message } from "$components/ui";
  import { _t, requestProblem, UserApi } from "$lib";
  import { onMount, tick, type Snippet } from "svelte";
  /** The code from the email, for signing in and for carrying on after a session ended. */
  let {
    ondone,
    onexpired,
    aside,
  }: {
    ondone: () => void;
    /** The password was typed too long ago. */
    onexpired: () => void;
    aside?: Snippet;
  } = $props();

  const LENGTH = 5;
  const WAIT_SECONDS = 60;
  const api = new UserApi();
  let code = $state("");
  let problem = $state("");
  let busy = $state(false);
  let wait = $state(WAIT_SECONDS);
  let input = $state<HTMLInputElement>();

  onMount(() => {
    input?.focus();
    const timer = setInterval(() => (wait = Math.max(0, wait - 1)), 1000);
    return () => clearInterval(timer);
  });

  const send = async (event?: Event) => {
    event?.preventDefault();
    if (busy || code.length !== LENGTH) return;
    busy = true;
    problem = "";
    const status = await api.validateOtp(code).catch(() => 0);
    if (status === 200) return ondone();
    if (status === 401) return onexpired();
    problem =
      status === 403
        ? "That code is not right. Check the newest email."
        : requestProblem(status);
    code = "";
    busy = false;
    await tick();
    input?.focus();
  };
  const typed = () => {
    code = code.replace(/\D/g, "").slice(0, LENGTH);
    if (code.length === LENGTH) send();
  };
  const again = async () => {
    wait = WAIT_SECONDS;
    problem = "";
    const status = await api.resendOtp().catch(() => 0);
    if (status === 401) return onexpired();
    if (status !== 200) problem = requestProblem(status);
    input?.focus();
  };
</script>

{#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
<form class="grid gap-4" onsubmit={send}>
  <Field label={$_t("Code")}>
    {#snippet children(field)}
      <input
        {...field}
        bind:this={input}
        bind:value={code}
        oninput={typed}
        name="code"
        class="control py-2! text-center font-mono text-[28px]/9! tracking-[0.35em]"
        inputmode="numeric"
        autocomplete="one-time-code"
        maxlength={LENGTH}
        required
        disabled={busy}
      />
    {/snippet}
  </Field>
  <Button kind="main" type="submit" {busy} class="w-full"
    >{$_t("Continue")}</Button
  >
</form>
<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
  <Button kind="text" disabled={wait > 0 || busy} onclick={again}>
    {wait
      ? $_t("Send a new code in {seconds} s", { values: { seconds: wait } })
      : $_t("Send a new code")}
  </Button>
  {@render aside?.()}
</div>
