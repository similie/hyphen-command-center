<script lang="ts">
  import { SimpleBody } from "$layouts";
  import { Button, Card, P, Spinner } from "flowbite-svelte";
  import { _t, UserApi } from "$lib";
  import { NavBranding, PasswordInput, Toast } from "$components";
  import { page } from "$app/state";
  const api = new UserApi();
  let password = $state("");
  let formElement = $state<HTMLFormElement | null>(null);
  let disabled = $state(true);
  let sending = $state(false);

  const onKeyup = () => {
    disabled = !formElement?.checkValidity();
  };

  const changePassword = async (event?: Event) => {
    event?.preventDefault();
    if (disabled || sending) {
      return;
    }
    sending = true;
    try {
      await api.resetPassword(page.data.session.user.uid, password);
      // A full load, so every part of the page starts with the new session.
      location.href = "/";
    } catch (e: any) {
      Toast.error($_t(e.message));
      sending = false;
    }
  };
</script>

<SimpleBody>
  <Card class="p-4 sm:p-6 md:p-8">
    <div class="flex justify-center items-center mb-4">
      <NavBranding />
      <div class="ml-auto">
        <h3 class="text-xl font-medium text-gray-900 dark:text-white">
          {$_t("New password")}
        </h3>
      </div>
    </div>
    {#if page.data.session?.user?.resetPassword}
      <P class="mb-4" size="sm"
        >{$_t("Please choose your own password before you continue")}</P
      >
    {/if}
    <form bind:this={formElement} onsubmit={changePassword}>
      <PasswordInput
        required={true}
        onkeyup={onKeyup}
        minCharacters={8}
        bind:password
        disabled={sending}
      />
    </form>
    <Button
      class="w-full mt-4"
      color={"alternative"}
      disabled={disabled || sending}
      onclick={changePassword}
    >
      {#if !sending}
        {$_t("Save password")}
      {:else}
        {$_t("Sending...")} <Spinner class="ms-2" size="4" />
      {/if}
    </Button>
  </Card>
</SimpleBody>
