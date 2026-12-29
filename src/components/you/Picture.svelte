<script lang="ts">
  import { Button } from "$components/ui";
  import UserAvatar from "$components/user/UserAvatar.svelte";
  import { _t, type UserRoles, type UUID } from "$lib";
  import CropPicture from "./CropPicture.svelte";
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
</script>

<div class="flex flex-wrap items-center gap-3">
  <UserAvatar {avatar} {square} />
  <Button {disabled} onclick={() => (open = true)}
    >{avatar ? $_t("Change picture") : $_t("Add a picture")}</Button
  >
  {#if avatar}
    <Button kind="text" {disabled} onclick={() => (avatar = undefined)}
      >{$_t("Remove picture")}</Button
    >
  {/if}
</div>
<CropPicture
  bind:open
  {title}
  {role}
  onpicture={({ uid }) => (avatar = uid)}
/>
