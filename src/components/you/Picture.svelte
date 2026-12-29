<script lang="ts">
  import ImageCropperModal from "$components/content/modals/ImageCropperModal.svelte";
  import { Button } from "$components/ui";
  import UserAvatar from "$components/user/UserAvatar.svelte";
  import { _t, type ApplicationDocumentModel, type UserRoles, type UUID } from "$lib";
  /** A picture and the ways to change it. It is kept together with the rest of the form. */
  let {
    avatar = $bindable(),
    disabled = false,
    title,
    square = false,
    role,
  }: {
    avatar?: UUID;
    disabled?: boolean;
    /** Above the picture while somebody cuts it to size. */
    title: string;
    square?: boolean;
    /** Who else may see it, from this role on. Otherwise people with your role. */
    role?: UserRoles;
  } = $props();
  let open = $state(false);
  let fileUrl = $state("");

  const choose = () => {
    // Always a new file, never the one that was there.
    fileUrl = "";
    open = true;
  };
  const take = (picture: ApplicationDocumentModel) => {
    avatar = picture.uid;
    open = false;
  };
</script>

<div class="flex flex-wrap items-center gap-3">
  <UserAvatar {avatar} {square} />
  <Button {disabled} onclick={choose}
    >{avatar ? $_t("Change picture") : $_t("Add a picture")}</Button
  >
  {#if avatar}
    <Button kind="text" {disabled} onclick={() => (avatar = undefined)}
      >{$_t("Remove picture")}</Button
    >
  {/if}
</div>
<ImageCropperModal
  {title}
  {role}
  aspect={1}
  document={take}
  bind:fileUrl
  bind:open
/>
