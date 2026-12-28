<script lang="ts">
  import { page } from "$app/state";
  import { FinishAccount, Step } from "$components/account";
  import { Button } from "$components/ui";
  import { _t } from "$lib";

  const { register } = page.data;
  let usable = $state(!!register);
  let waiting = $state(false);
</script>

{#if waiting}
  <Step title={$_t("Almost there")}>
    {#snippet lead()}{$_t(
        "Your account is made. Someone who manages users has to let you in before you can sign in. You get an email when they do.",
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
    <FinishAccount
      person={register}
      proof={{ uid: register.uid }}
      onwaiting={() => (waiting = true)}
      onended={() => (usable = false)}
    />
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
