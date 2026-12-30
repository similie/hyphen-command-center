<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Toast } from "$components";
  import { CodeForm, Step } from "$components/account";
  import { Button } from "$components/ui";
  import { _t, afterSignIn, t } from "$lib";

  // Only known when they signed in with an email address, and until a reload.
  const sentTo = $derived(page.state.sentTo);

  const expired = async () => {
    await goto(`/signin${page.url.search}`);
    Toast.info(t("That took a while. Sign in again to get a new code."));
  };
</script>

<Step title={$_t("Enter your code")}>
  {#snippet lead()}
    {sentTo
      ? $_t(
          "We emailed a 5-digit code to {address}. It works for 5 minutes.",
          { values: { address: sentTo } },
        )
      : $_t("We emailed you a 5-digit code. It works for 5 minutes.")}
  {/snippet}
  <!-- A full load, so every part of the page starts with the new session. -->
  <CodeForm ondone={() => (location.href = afterSignIn(page.url))} onexpired={expired}>
    {#snippet aside()}
      <Button kind="text" href={`/signin${page.url.search}`}>{$_t("Back to sign in")}</Button>
    {/snippet}
  </CodeForm>
</Step>
