<script lang="ts">
  import { page } from "$app/state";
  import { afterNavigate } from "$app/navigation";
  import { UserAvatar } from "$components/user";
  import { _t, prefer, siteUser, UserApi, UserRolesStringsNames } from "$lib";
  import { isNight, readTheme, showTheme } from "$lib/theme";
  import { onMount } from "svelte";

  const user = $derived($siteUser ?? page.data.session?.user);
  const role = $derived(
    UserRolesStringsNames[
      String(user?.role) as keyof typeof UserRolesStringsNames
    ],
  );
  const initials = $derived(
    (user?.name ?? "")
      .split(/\s+/)
      .map((part: string) => part[0] ?? "")
      .slice(0, 2)
      .join("")
      .toUpperCase(),
  );

  let open = $state(false);
  let box = $state<HTMLElement>();
  let button = $state<HTMLButtonElement>();

  onMount(readTheme);
  afterNavigate(() => (open = false));

  const toggleTheme = () => {
    const theme = $isNight ? "light" : "dark";
    if (!user) return showTheme(theme);
    // It shows here either way.
    prefer({ theme }).catch((error) =>
      console.error("Error keeping the colours:", error),
    );
  };
  const signOut = async () => {
    await new UserApi().logout();
    location.reload();
  };
  const away = (event: MouseEvent) => {
    if (open && !box?.contains(event.target as Node)) open = false;
  };
  const escape = (event: KeyboardEvent) => {
    if (!open || event.key !== "Escape") return;
    open = false;
    button?.focus();
  };
  const item =
    "flex min-h-11 w-full items-center px-4 text-left text-sm font-medium no-underline hover:bg-tint";
</script>

<svelte:window onclick={away} onkeydown={escape} />

{#if user}
  <div
    bind:this={box}
    class="relative"
    onfocusout={(event) => {
      const next = event.relatedTarget as Node | null;
      if (next && !box?.contains(next)) open = false;
    }}
  >
    <button
      bind:this={button}
      type="button"
      aria-label="{$_t('Your account')}{user.avatar ? '' : `, ${initials}`}"
      aria-expanded={open}
      aria-controls="account-menu"
      class="grid size-11 place-items-center overflow-hidden rounded-full bg-tint text-sm font-medium hover:outline hover:outline-border-strong"
      onclick={() => (open = !open)}
    >
      {#if user.avatar}
        <UserAvatar avatar={user.avatar} size="md" />
      {:else}
        {initials}
      {/if}
    </button>
    {#if open}
      <div
        id="account-menu"
        class="absolute top-[52px] right-0 z-10 w-60 overflow-hidden rounded-xl border border-border-strong bg-raised"
      >
        <div class="border-b border-hairline px-4 py-3">
          <p class="truncate font-medium">{user.name}</p>
          <p class="text-[13px]/5 text-muted">{$_t(role ?? "")}</p>
        </div>
        <a href="/profile" class={item}>{$_t("Your account")}</a>
        <button type="button" class={item} onclick={toggleTheme}
          >{$isNight ? $_t("Use day colours") : $_t("Use night colours")}</button
        >
        <button
          id="logout"
          type="button"
          class="{item} border-t border-hairline"
          onclick={signOut}>{$_t("Sign out")}</button
        >
      </div>
    {/if}
  </div>
{:else}
  <button
    type="button"
    class="min-h-11 text-sm font-medium text-muted hover:text-ink"
    onclick={toggleTheme}
    >{$isNight ? $_t("Day colours") : $_t("Night colours")}</button
  >
  <a
    href="/signin"
    class="inline-flex min-h-11 items-center text-sm font-medium no-underline"
    >{$_t("Sign in")}</a
  >
{/if}
