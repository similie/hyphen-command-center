<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Toast } from "$components";
  import { PasswordField, Step } from "$components/account";
  import { Button, Message } from "$components/ui";
  import { _t, requestProblem, RequestError, t, UserApi } from "$lib";

  const api = new UserApi();
  let password = $state("");
  let busy = $state(false);
  let problem = $state("");
  let usable = $state(!!page.data.token);
  const title = $derived(
    page.data.invited
      ? $_t("Choose your password")
      : $_t("Choose a new password"),
  );

  const save = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    problem = "";
    try {
      const { ok } = await api.resetPublicUserPassword(
        page.data.token,
        password,
      );
      if (ok) {
        await goto("/signin");
        Toast.success(t("Password saved. Sign in with it."));
        return;
      }
      usable = false;
    } catch (error) {
      const { status } = error as RequestError;
      if (status === 400) usable = false;
      else problem = requestProblem(status);
    }
    busy = false;
  };
</script>

{#if usable}
  <Step {title}>
    {#if problem}<Message kind="problem" title={$_t(problem)} />{/if}
    <form class="grid gap-4" onsubmit={save}>
      <PasswordField
        label={page.data.invited ? $_t("Password") : $_t("New password")}
        fresh
        bind:value={password}
      />
      <Button kind="main" type="submit" {busy} class="w-full"
        >{$_t("Save password")}</Button
      >
    </form>
  </Step>
{:else}
  <Step title={$_t("This link has run out")}>
    {#snippet lead()}{$_t(
        "Each link works once, and only for a while. Your password is still the same.",
      )}{/snippet}
    <div class="flex flex-wrap gap-2.5">
      <Button kind="main" href="/account/forgot-password"
        >{$_t("Send a new link")}</Button
      >
      <Button href="/signin">{$_t("Back to sign in")}</Button>
    </div>
  </Step>
{/if}
