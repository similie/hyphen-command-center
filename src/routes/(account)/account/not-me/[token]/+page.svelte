<script lang="ts">
  import { page } from "$app/state";
  import { Step } from "$components/account";
  import { Button, Message } from "$components/ui";
  import { _t, requestProblem, RequestError, UserApi } from "$lib";

  const api = new UserApi();
  let busy = $state(false);
  let problem = $state("");
  let usable = $state(!!page.data.token);
  let result = $state<{ sent: boolean }>();

  const secure = async () => {
    busy = true;
    problem = "";
    try {
      result = await api.undoPasswordChange(page.data.token);
    } catch (error) {
      const { status } = error as RequestError;
      if (status === 400) usable = false;
      else problem = requestProblem(status);
    }
    busy = false;
  };
</script>

{#snippet reset()}
  <div class="flex flex-wrap gap-2.5">
    <Button kind="main" href="/account/forgot-password"
      >{$_t("Send a reset link")}</Button
    >
    <Button href="/signin">{$_t("Back to sign in")}</Button>
  </div>
{/snippet}

{#if result?.sent}
  <Step title={$_t("Your account is closed off")}>
    {#snippet lead()}{$_t(
        "Everyone is signed out and the new password no longer works. We emailed you a link to choose another one.",
      )}{/snippet}
    <Button href="/signin" class="justify-self-start"
      >{$_t("Back to sign in")}</Button
    >
  </Step>
{:else if result}
  <Step title={$_t("Your account is closed off")}>
    {#snippet lead()}{$_t(
        "Everyone is signed out and the new password no longer works. The email with a new link could not be sent, so ask for one here.",
      )}{/snippet}
    {@render reset()}
  </Step>
{:else if usable}
  <Step title={$_t("Didn't change your password?")}>
    {#snippet lead()}{$_t(
        "This signs everyone out of your account, stops the new password, and emails you a link to choose another one.",
      )}{/snippet}
    {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
    <Button kind="main" {busy} class="w-full" onclick={secure}
      >{$_t("Close off my account")}</Button
    >
    <Button kind="text" href="/" class="justify-self-start"
      >{$_t("It was me after all")}</Button
    >
  </Step>
{:else}
  <Step title={$_t("This link has run out")}>
    {#snippet lead()}{$_t(
        "It was used already, or it is more than 7 days old. You can still reset your password.",
      )}{/snippet}
    {@render reset()}
  </Step>
{/if}
