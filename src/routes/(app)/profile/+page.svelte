<script lang="ts">
  import { AboutYou, HowYouSee, NewPassword, YourPhones } from "$components/you";
  import { Button } from "$components/ui";
  import { Columns, Page } from "$layouts";
  import { _t, siteUser, UserApi } from "$lib";
  import { ROLE_NAMES } from "$lib/roles";
  /** What people decide about themselves. */
  const signOut = async () => {
    await new UserApi().logout();
    location.reload();
  };
</script>

<Page title={$_t("Your account")}>
  {#snippet lead()}
    {$_t("{role}. Signed in as {name}.", {
      values: {
        role: $_t(ROLE_NAMES[$siteUser?.role ?? 0]),
        name: $siteUser?.username ?? "",
      },
    })}
  {/snippet}
  {#snippet actions()}
    <Button onclick={signOut}>{$_t("Sign out")}</Button>
  {/snippet}
  {#if $siteUser}
    <Columns>
      {#snippet main()}
        <AboutYou user={$siteUser!} />
        <HowYouSee />
      {/snippet}
      {#snippet side()}
        <NewPassword user={$siteUser!} />
        <YourPhones />
      {/snippet}
    </Columns>
  {/if}
</Page>
