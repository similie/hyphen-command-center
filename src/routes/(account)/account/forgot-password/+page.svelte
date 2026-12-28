<script lang="ts">
  import { Step } from "$components/account";
  import { Button, Field, Message } from "$components/ui";
  import { _t, requestProblem, RequestError, UserApi } from "$lib";

  const api = new UserApi();
  let identifier = $state("");
  let busy = $state(false);
  let asked = $state(false);
  let problem = $state("");

  const send = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    try {
      // Whether there is such an account, or a link on its way already, is
      // not something to tell whoever asks.
      await api.setPasswordReset(identifier.trim());
      asked = true;
    } catch (error) {
      problem = requestProblem((error as RequestError).status);
    }
    busy = false;
  };
</script>

{#if asked}
  <Step title={$_t("Check your email")}>
    {#snippet lead()}{$_t(
        "If an account matches, a reset link is on its way. It works for 15 minutes.",
      )}{/snippet}
    <div class="flex flex-wrap gap-2.5">
      <Button href="/signin">{$_t("Back to sign in")}</Button>
      <Button onclick={() => (asked = false)}
        >{$_t("Try another address")}</Button
      >
    </div>
  </Step>
{:else}
  <Step title={$_t("Forgotten your password?")}>
    {#snippet lead()}{$_t(
        "Enter your email or username and we'll send a link to choose a new one.",
      )}{/snippet}
    {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
    <form class="grid gap-4" onsubmit={send}>
      <Field label={$_t("Email or username")}>
        {#snippet children(field)}
          <input
            {...field}
            name="username"
            class="control"
            autocomplete="username"
            autocapitalize="none"
            spellcheck="false"
            required
            bind:value={identifier}
          />
        {/snippet}
      </Field>
      <Button kind="main" type="submit" {busy} class="w-full"
        >{$_t("Send reset link")}</Button
      >
    </form>
    <Button kind="text" href="/signin" class="justify-self-start"
      >{$_t("Back to sign in")}</Button
    >
  </Step>
{/if}
