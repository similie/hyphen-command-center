<script lang="ts">
  import ImageCropperModal from "$components/content/modals/ImageCropperModal.svelte";
  import { Button } from "$components/ui";
  import { UserAvatar } from "$components/user";
  import { _t, type ApplicationDocumentModel, type UUID } from "$lib";
  /** Your picture. It is kept together with the rest of the form. */
  let {
    avatar = $bindable(),
    disabled = false,
  }: { avatar?: UUID; disabled?: boolean } = $props();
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
  <UserAvatar {avatar} />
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
  title={$_t("Your picture")}
  aspect={1}
  document={take}
  bind:fileUrl
  bind:open
/>
