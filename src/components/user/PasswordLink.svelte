<script lang="ts">
  import { _t, copyToClipboard } from "$lib";
  import { Toast } from "$components/toasts";
  import { A, Input, P } from "flowbite-svelte";

  // For when the email could not be sent, so an admin can pass the link on.
  let { link } = $props<{ link: string }>();
  const copy = () =>
    copyToClipboard(link, () => Toast.success($_t("Link copied")));
</script>

<div class="flex flex-col space-y-2">
  <P size="sm"
    >{$_t(
      "The email could not be sent. Give this person the link yourself. It works once",
    )}</P
  >
  <div class="flex space-x-2 items-center">
    <Input type="text" readonly value={link} />
    <A onclick={copy}>{$_t("Copy")}</A>
  </div>
</div>
