<script lang="ts">
  import {
    UserEmailInput,
    UserRoleSelect,
    ModelCreateLoader,
    AvatarBuilder,
    Toast,
    UsernameGen,
    DestroyModelModal,
  } from "$components";

  import {
    type UserModel,
    UserRoles,
    _t,
    siteUser,
    Debounce,
    ModelActions,
    UserApi,
  } from "$lib";
  import { Button, Modal, Label, Input } from "flowbite-svelte";
  import { tick } from "svelte";
  import PasswordLink from "../PasswordLink.svelte";

  let {
    open = $bindable(false),
    model = $bindable(),
    oninput,
  } = $props<{
    open?: boolean;
    model: UserModel;
    oninput?: (action: ModelActions, user: UserModel) => void;
  }>();

  let saveModel: UserModel | Partial<UserModel> = $state(model);
  let deleteModal = $state(false);
  let saving = $state(false);
  let link = $state<string | undefined>();
  let allRequired = $state(false);
  let emailValid = $state(true);
  const api = new UserApi();
  const debounce = new Debounce();

  let dirty = $state(false);

  const onInput = debounce.bounce(() => {
    dirty = true;
    allRequired = UserApi.fieldValidator(saveModel);
  }, 300);

  const deleteContent = async () => {
    if (!model.uid) {
      return;
    }
    try {
      await api.destroy({ uid: model.uid });
    } catch (e: any) {
      return Toast.error($_t(e.message));
    }
    oninput && oninput(ModelActions.DELETE, model);
  };

  const checkValidity = () => {
    onInput();
  };

  const clear = () => {
    dirty = false;
    link = undefined;
    saveModel = {
      ...model,
    };

    if (saveModel.uid) {
      return;
    }
  };

  const sendLink = async () => {
    try {
      const result = await api.sendPasswordLink(model.uid);
      link = result.link;
      if (result.sent) {
        Toast.success($_t("Password link sent"));
      } else {
        Toast.error($_t("The email could not be sent"));
      }
    } catch (e: any) {
      Toast.error($_t(e.message));
    }
  };

  const saveUser = async () => {
    saving = true;
    try {
      const action = model.uid ? ModelActions.UPDATE : ModelActions.CREATE;
      const changeModel = model.uid
        ? await api.update(saveModel, { uid: model.uid })
        : await api.create(saveModel);
      if (model.uid) {
        model = changeModel;
      }
      oninput && oninput(action, changeModel);
    } catch (e) {
      console.error("User Creation Error", e);
      Toast.error($_t((e as Error).message));
    } finally {
      clear();
      await tick();
      saving = false;
    }
  };
  let isUserManager = $derived(
    $siteUser && $siteUser.role >= UserRoles.USER_MANAGER,
  );
</script>

{#if isUserManager}
  <DestroyModelModal
    bind:open={deleteModal}
    onDestroy={deleteContent}
    title={`${$_t("Delete User")}: ${model.name}`}
    body="Removing this user cannot be undone. Please confirm this action."
  />
{/if}
<Modal size="sm" bind:open>
  {#snippet header()}
    <div class="flex space-x-2 items-center align-center w-full">
      <AvatarBuilder
        disabled={saving}
        bind:avatar={saveModel.avatar}
        onavatar={checkValidity}
      />
      <div>
        {$_t(saveModel.uid ? "Update" : "Create") + " " + $_t("User")}
      </div>
    </div>
  {/snippet}
  {#if !saving}
    <form oninput={checkValidity}>
      <div class="grid grid-cols-2 gap-4">
        {#if isUserManager}
          <div>
            <Label for="name">{$_t("Full name")}</Label>
            <Input
              type="text"
              id="name"
              placeholder={$_t("Full name")}
              bind:value={saveModel.name}
              required
            />
          </div>
          <UserRoleSelect bind:model={saveModel.role} />
        {/if}
        <div>
          <Label for="username" class="mb-2"
            >{$_t("Username")}
            <small class="text-gray-500"
              >({$_t("Minimum eight characters")})</small
            ></Label
          >
          <UsernameGen bind:valid={emailValid} bind:user={saveModel} />
        </div>
        <div>
          <Label for="email" class="mb-2">{$_t("Email")}</Label>
          <UserEmailInput bind:user={saveModel} onChange={checkValidity} />
        </div>
      </div>
      <div class="mt-4">
        {#if saveModel.uid}
          <Button type="button" onclick={sendLink}
            >{$_t("Send a link to change the password")}</Button
          >
        {/if}
        {#if link}
          <div class="mt-4"><PasswordLink {link} /></div>
        {/if}
      </div>
    </form>
  {:else}
    <ModelCreateLoader caption="User" />
  {/if}
  {#snippet footer()}
    {#if isUserManager && !saving}
      <div class="flex w-full">
        <div class="ml-auto flex content-center space-x-4">
          {#if $siteUser && $siteUser.uid !== model.uid}
            <Button color="alternative" onclick={() => (deleteModal = true)}>
              {$_t("Delete")}
            </Button>
          {/if}
          <Button
            disabled={!dirty || !allRequired || !emailValid}
            class="ml-auto"
            color="primary"
            type="button"
            onclick={saveUser}
          >
            {$_t(model.uid ? "Update" : "Save")}
          </Button>
        </div>
      </div>
    {/if}
  {/snippet}
</Modal>
