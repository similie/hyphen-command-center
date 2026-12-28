<script lang="ts">
  import { page } from "$app/state";
  import { FinishAccount, Step } from "$components/account";
  import { Button } from "$components/ui";
  import { _t } from "$lib";
  import { ROLE_NAMES } from "$lib/roles";

  const { invitation, token } = page.data;
  let usable = $state(!!invitation);
</script>

{#if usable}
  <Step title={$_t("You're invited")}>
    {#snippet lead()}{$_t("{address} joins as {role}.", {
        values: {
          address: invitation.email,
          role: $_t(ROLE_NAMES[invitation.role]).toLowerCase(),
        },
      })}{/snippet}
    <FinishAccount
      person={invitation}
      proof={{ token }}
      onended={() => (usable = false)}
    />
  </Step>
{:else}
  <Step title={$_t("This link has run out")}>
    {#snippet lead()}{$_t(
        "It was used already, is older than 7 days, or a newer one was sent. If you finished your account, sign in. If not, ask for a new invitation.",
      )}{/snippet}
    <Button kind="main" href="/signin" class="justify-self-start"
      >{$_t("Sign in")}</Button
    >
  </Step>
{/if}
