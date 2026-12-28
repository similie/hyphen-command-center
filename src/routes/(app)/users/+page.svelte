<script lang="ts">
  import { page } from "$app/state";
  import { AdminUserTable } from "$components";
  import { Button, Drawer } from "$components/ui";
  import UserAccountForm from "$components/user/UserAccountForm.svelte";
  import { Page } from "$layouts";
  import { _t, type UserModel } from "$lib";
  let adding = $state(false);
  let reload = $state<(() => void) | undefined>(undefined);

  const addedUser = (user: UserModel) => {
    if (!page.data.users) {
      page.data.users = [];
    }
    page.data.users.unshift(user);
    page.data.count = (page.data.count || 0) + 1;
    reload && reload();
  };
</script>

<Page title={$_t("Users")}>
  {#snippet lead()}{$_t("Who can sign in, and what they can do.")}{/snippet}
  {#snippet actions()}
    <Button kind="main" onclick={() => (adding = true)}
      >{$_t("Add a user")}</Button
    >
  {/snippet}
  <AdminUserTable
    bind:reload
    users={page.data.users}
    count={page.data.count}
    limit={page.data.limit}
  />
</Page>

<Drawer bind:open={adding} wide title={$_t("Add a user")}>
  <UserAccountForm autoClear={true} oncomplete={addedUser} />
</Drawer>
