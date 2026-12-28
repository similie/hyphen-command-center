<script lang="ts">
  import { page } from "$app/state";
  import { PasswordField, Step, UsernameField } from "$components/account";
  import { Button, Field, Message } from "$components/ui";
  import {
    _t,
    FIRST_ADMIN_EMAIL,
    requestProblem,
    RequestError,
    UserApi,
  } from "$lib";

  const api = new UserApi();
  const { user } = page.data.session;
  // The admin of a new install, who isn't anyone in particular yet.
  const first = user.resetPassword && user.email === FIRST_ADMIN_EMAIL;
  let name = $state("");
  let email = $state("");
  let username = $state("");
  let password = $state("");
  let busy = $state(false);
  let problem = $state("");

  const save = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    try {
      if (first) await api.profile(user.uid, { name, email, username });
      await api.resetPassword(user.uid, password);
      // A full load, so every part of the page starts with the new session.
      location.href = "/";
    } catch (error) {
      const { status, message } = error as RequestError;
      problem = [400, 409].includes(status) ? message : requestProblem(status);
      busy = false;
    }
  };
</script>

<Step
  title={first ? $_t("Make this yours") : $_t("Choose a new password")}
>
  {#snippet lead()}
    {#if first}
      {$_t(
        "A new install starts with an admin nobody owns, and a password from the server's log. Replace both before you connect anything.",
      )}
    {:else if user.resetPassword}
      {$_t("Choose your own password before you continue.")}
    {:else}
      {$_t("You stay signed in here, and are signed out everywhere else.")}
    {/if}
  {/snippet}
  {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
  <form class="grid gap-4" onsubmit={save}>
    {#if first}
      <Field label={$_t("Your name")}>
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
      <Field label={$_t("Email, for sign-in codes and resets")}>
        {#snippet children(field)}
          <input
            {...field}
            name="email"
            type="email"
            class="control"
            autocomplete="email"
            maxlength="150"
            required
            bind:value={email}
          />
        {/snippet}
      </Field>
      <UsernameField bind:value={username} own={user.username} />
    {/if}
    <PasswordField label={$_t("New password")} fresh bind:value={password} />
    <Button kind="main" type="submit" {busy} class="w-full"
      >{first ? $_t("Save and continue") : $_t("Save password")}</Button
    >
  </form>
</Step>
