<script lang="ts">
  import { page } from "$app/state";
  import { PasswordField, Step } from "$components/account";
  import { Button, Message } from "$components/ui";
  import {
    _t,
    requestProblem,
    RequestError,
    UserApi,
  } from "$lib";

  const api = new UserApi();
  const { user } = page.data.session;
  let password = $state("");
  let busy = $state(false);
  let problem = $state("");

  const save = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    try {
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
  title={$_t("Choose a new password")}
>
  {#snippet lead()}{$_t("Choose your own password before you continue.")}{/snippet}
  {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
  <form class="grid gap-4" onsubmit={save}>
    <PasswordField label={$_t("New password")} fresh bind:value={password} />
    <Button kind="main" type="submit" {busy} class="w-full"
      >{$_t("Save password")}</Button
    >
  </form>
</Step>
