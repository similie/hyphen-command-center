<script lang="ts">
  import { page } from "$app/state";
  import { Button, Strip } from "$components/ui";
  import { _t, seenAs, stopViewing, viewAs } from "$lib";
  import { ROLE_NAMES } from "$lib/roles";
  /** Says that the pages look as they do to someone with another role. */
  const real = $derived(page.data.session?.user);
  const seen = $derived(seenAs(real, $viewAs));
</script>

{#if seen && seen !== real}
  <Strip>
    {$_t("You are seeing Hyphen as a {role}.", {
      values: { role: $_t(ROLE_NAMES[seen.role]).toLowerCase() },
    })}
    <span class="text-muted">{$_t("Your own role has not changed.")}</span>
    {#snippet actions()}
      <Button onclick={stopViewing}>{$_t("Stop")}</Button>
    {/snippet}
  </Strip>
{/if}
