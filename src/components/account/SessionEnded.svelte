<script lang="ts">
  import { invalidateAll } from "$app/navigation";
  import { Toast } from "$components/toasts";
  import { Button, Dialog, Message } from "$components/ui";
  import {
    _t,
    requestProblem,
    RequestError,
    resume,
    sessionEnded,
    signInProblem,
    siteUser,
    t,
    UserApi,
  } from "$lib";
  import CodeForm from "./CodeForm.svelte";
  import PasswordField from "./PasswordField.svelte";
  /** Signing in again on top of what someone was doing, so that stays open. */
  const api = new UserApi();
  let open = $state(false);
  let password = $state("");
  let busy = $state(false);
  let askCode = $state(false);
  let problem = $state("");

  // Every request that runs into it opens this again.
  $effect(() => {
    open = $sessionEnded > 0;
  });

  const carryOn = async () => {
    // The details in the page may be old: a role can have changed.
    await invalidateAll();
    resume();
    askCode = false;
    Toast.success(t("Welcome back"), 4000);
  };

  const signIn = async (event: Event) => {
    event.preventDefault();
    if (busy || !$siteUser) return;
    busy = true;
    problem = "";
    try {
      const identifier = $siteUser.username;
      const answer = await api.login({ identifier, password });
      if (answer?.success) await carryOn();
      else if (answer?.code) askCode = true;
      else problem = signInProblem(answer);
    } catch (error) {
      problem = requestProblem((error as RequestError).status);
    }
    password = "";
    busy = false;
  };
</script>

<Dialog bind:open keep title={$_t("Your session ended")}>
  <div class="grid gap-4">
    <p class="text-muted">
      {$_t("Sign in again and carry on. What you were doing is still here.")}
    </p>
    <p>{$siteUser?.name}<br /><span class="text-muted">{$siteUser?.email}</span></p>
    {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
    {#if askCode}
      <p>{$_t("We emailed you a 5-digit code. It works for 5 minutes.")}</p>
      <CodeForm ondone={carryOn} onexpired={() => (askCode = false)} />
    {:else}
      <form class="grid gap-4" onsubmit={signIn}>
        <!-- For password managers. -->
        <input
          type="text"
          name="username"
          autocomplete="username"
          value={$siteUser?.username}
          readonly
          hidden
        />
        <PasswordField label={$_t("Password")} bind:value={password} />
        <div class="flex flex-wrap gap-2.5">
          <Button kind="main" type="submit" {busy}>{$_t("Carry on")}</Button>
          <Button
            onclick={() => {
              // A full load, so nothing of this person stays behind.
              location.href = "/signin";
            }}>{$_t("Use another account")}</Button
          >
        </div>
      </form>
    {/if}
  </div>
</Dialog>
