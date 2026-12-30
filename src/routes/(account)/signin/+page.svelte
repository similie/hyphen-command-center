<script lang="ts">
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { PasswordField, Step } from "$components/account";
  import { Button, Field, Message } from "$components/ui";
  import {
    _t,
    afterSignIn,
    APPLICATION_ROUTING,
    isEmail,
    maskEmail,
    requestProblem,
    RequestError,
    signInProblem,
    siteUser,
    UserApi,
  } from "$lib";

  const api = new UserApi();
  let identifier = $state("");
  let password = $state("");
  let busy = $state(false);
  let problem = $state("");

  const signIn = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    try {
      const answer = await api.login({ identifier, password });
      if (answer?.code) {
        const sentTo = isEmail(identifier) ? maskEmail(identifier) : "";
        return await goto(APPLICATION_ROUTING().ACCOUNTS.otp + page.url.search, {
          state: { sentTo },
        });
      }
      if (answer?.success) {
        // A full load, so every part of the page starts with the new session.
        location.href = afterSignIn(page.url);
        return;
      }
      problem = signInProblem(answer);
      password = "";
    } catch (error) {
      problem = requestProblem((error as RequestError).status);
    }
    busy = false;
  };

  const signOut = async () => {
    await api.logout();
    location.reload();
  };
</script>

{#if $siteUser}
  <Step title={$_t("You are signed in")}>
    {#snippet lead()}{$_t("As {name}.", {
        values: { name: $siteUser?.name ?? "" },
      })}{/snippet}
    <div class="flex flex-wrap gap-2.5">
      {#if afterSignIn(page.url) === "/"}
        <Button kind="main" href="/">{$_t("Go to the fleet")}</Button>
      {:else}
        <Button kind="main" href={afterSignIn(page.url)}>{$_t("Go on")}</Button>
      {/if}
      <Button onclick={signOut}>{$_t("Sign out")}</Button>
    </div>
  </Step>
{:else}
  <Step title={$_t("Sign in")}>
    {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
    <form class="grid gap-4" onsubmit={signIn}>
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
      <PasswordField label={$_t("Password")} bind:value={password} />
      <Button kind="main" type="submit" {busy} class="w-full"
        >{busy ? $_t("Signing in") : $_t("Sign in")}</Button
      >
    </form>
    <div class="flex flex-wrap justify-between gap-x-4 gap-y-1">
      <Button kind="text" href="/account/forgot-password"
        >{$_t("Forgotten your password?")}</Button
      >
      {#if page.data.config?.publicSite}
        <Button kind="text" href="/account">{$_t("Create an account")}</Button>
      {/if}
    </div>
  </Step>
{/if}
