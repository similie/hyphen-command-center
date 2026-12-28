<script lang="ts">
  import { page } from "$app/state";
  import { Button } from "$components/ui";
  import { _t, siteUser, stopViewing } from "$lib";
  import { roleFor } from "$lib/navigation";
  import { FOR_ROLE, ROLE_NAMES } from "$lib/roles";
  /** What someone with another role gets instead of this page. */
  const title = $derived($_t("You can't open this page"));
</script>

<svelte:head><title>{title} · Hyphen</title></svelte:head>

<div
  class="mx-auto grid min-h-[62vh] w-full max-w-[1360px] flex-1 content-center px-[max(20px,2vw)] py-14"
>
  <div class="grid max-w-[560px] gap-4">
    <h1>{title}</h1>
    <p>
      {$_t(FOR_ROLE[roleFor(page.url.pathname) ?? 0] ?? "It is for people with another role.")}
      {$_t("You are looking as a {role}.", {
        values: { role: $_t(ROLE_NAMES[$siteUser?.role ?? 0]).toLowerCase() },
      })}
    </p>
    <div class="mt-2 flex flex-wrap gap-2.5">
      <Button kind="main" href="/">{$_t("Go to the fleet")}</Button>
      <Button onclick={stopViewing}>{$_t("Stop")}</Button>
    </div>
  </div>
</div>
