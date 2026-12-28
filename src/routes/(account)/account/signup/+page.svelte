<script lang="ts">
  import { page } from "$app/state";
  import { PasswordField, Step, UsernameField } from "$components/account";
  import { Button, Field, Message } from "$components/ui";
  import {
    _t,
    formatMessageServerMessage,
    requestProblem,
    RequestError,
    suggestUsername,
    UserApi,
  } from "$lib";

  const api = new UserApi();
  const { register } = page.data;
  let usable = $state(!!register);
  let name = $state(register?.name ?? "");
  let username = $state(suggestUsername(register?.email));
  let password = $state("");
  let busy = $state(false);
  let waiting = $state(false);
  let problem = $state("");

  const create = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    try {
      const answer = await api.accountCreate({
        uid: register.uid,
        name,
        username,
        password,
      });
      if (!answer?.pending) {
        // A full load, so every part of the page starts with the new session.
        location.href = "/";
        return;
      }
      waiting = true;
    } catch (error) {
      const { status, message } = error as RequestError;
      if (status === 401) usable = false;
      else if (status === 400) problem = formatMessageServerMessage(message);
      else problem = requestProblem(status);
    }
    busy = false;
  };
</script>

{#if waiting}
  <Step title={$_t("Almost there")}>
    {#snippet lead()}{$_t(
        "Your account is made. Someone who manages users has to let you in before you can sign in.",
      )}{/snippet}
    <Button href="/signin" class="justify-self-start"
      >{$_t("Back to sign in")}</Button
    >
  </Step>
{:else if usable}
  <Step title={$_t("Finish your account")}>
    {#snippet lead()}{$_t("{address} is confirmed.", {
        values: { address: register.email },
      })}{/snippet}
    {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
    <form class="grid gap-4" onsubmit={create}>
      <Field label={$_t("Full name")}>
        {#snippet children(field)}
          <input
            {...field}
            name="name"
            class="control"
            autocomplete="name"
            maxlength="150"
            required
            bind:value={name}
          />
        {/snippet}
      </Field>
      <UsernameField bind:value={username} token={register.uid} />
      <PasswordField label={$_t("Password")} fresh bind:value={password} />
      <Button kind="main" type="submit" {busy} class="w-full"
        >{$_t("Create account")}</Button
      >
    </form>
  </Step>
{:else}
  <Step title={$_t("This link has run out")}>
    {#snippet lead()}{$_t(
        "It was used already, or a part of it is missing. If you finished your account, sign in.",
      )}{/snippet}
    <div class="flex flex-wrap gap-2.5">
      <Button kind="main" href="/signin">{$_t("Sign in")}</Button>
      <Button href="/account">{$_t("Create an account")}</Button>
    </div>
  </Step>
{/if}
