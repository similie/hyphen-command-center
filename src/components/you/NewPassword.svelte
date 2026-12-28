<script lang="ts">
  import { PasswordField } from "$components/account";
  import { Toast } from "$components/toasts";
  import { Button, Message, Panel } from "$components/ui";
  import {
    _t,
    isPassword,
    requestProblem,
    RequestError,
    t,
    UserApi,
    type UserModel,
  } from "$lib";
  let { user }: { user: UserModel } = $props();

  let current = $state("");
  let password = $state("");
  let busy = $state(false);
  let problem = $state("");

  const save = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    try {
      await new UserApi().resetPassword(user.uid, password, current);
      [current, password] = ["", ""];
      Toast.success(
        t("Password changed. You are signed out everywhere else."),
        6000,
      );
    } catch (error) {
      const { status, message } = error as RequestError;
      problem = message && [400, 429].includes(status) ? message : requestProblem(status);
    }
    busy = false;
  };
</script>

<Panel title={$_t("Password")}>
  <form class="grid gap-4" onsubmit={save}>
    {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
    <!-- So that a password manager knows whose it is. -->
    <input
      class="hidden"
      autocomplete="username"
      tabindex="-1"
      readonly
      value={user.username}
    />
    <PasswordField label={$_t("Current password")} bind:value={current} />
    <PasswordField label={$_t("New password")} fresh bind:value={password} />
    <Button
      type="submit"
      {busy}
      disabled={!current || !isPassword(password)}
      class="justify-self-start">{$_t("Change password")}</Button
    >
  </form>
</Panel>
