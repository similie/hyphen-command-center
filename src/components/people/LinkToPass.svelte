<script lang="ts">
  import { Toast } from "$components/toasts";
  import { Button, Message } from "$components/ui";
  import { _t, copyToClipboard, t } from "$lib";
  /** For when an email could not be sent. Only an admin gets the link. */
  let { link }: { link?: string } = $props();
  const copy = () =>
    copyToClipboard(link!, () => Toast.success(t("Link copied"), 3000));
</script>

<Message kind="warning" title={$_t("The email could not be sent")}>
  {#if link}
    <p>
      {$_t(
        "Give this person the link yourself, in a way only they can read. It works once.",
      )}
    </p>
    <input
      class="control mt-2.5 font-mono text-[13px]"
      aria-label={$_t("Link")}
      readonly
      value={link}
      onfocus={(event) => event.currentTarget.select()}
    />
  {:else}
    {$_t("Try again later. An admin can also get a link to pass on.")}
  {/if}
  {#snippet actions()}
    {#if link}<Button onclick={copy}>{$_t("Copy the link")}</Button>{/if}
  {/snippet}
</Message>
