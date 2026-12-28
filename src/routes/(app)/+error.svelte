<script lang="ts">
  import { page } from "$app/state";
  import { Toast } from "$components/toasts";
  import { Button } from "$components/ui";
  import {
    _t,
    copyToClipboard,
    siteUser,
    t,
    UserRoles,
    UserRolesStringsNames,
  } from "$lib";
  import { roleFor } from "$lib/navigation";

  type Part = "fleet" | "devices" | "retry" | "reference" | "signin";
  type Problem = { title: string; text: string; actions: Part[] };

  const FOR: Partial<Record<UserRoles, string>> = {
    [UserRoles.MANAGER]: "It is for managers, user managers and admins.",
    [UserRoles.USER_MANAGER]: "It is for user managers and admins.",
    [UserRoles.ADMIN]: "It is for admins.",
  };
  const BROKEN: Problem = {
    title: "Something broke on our side",
    text: "Your devices are still recording. Try again, and if it keeps happening, send us the reference.",
    actions: ["retry", "reference"],
  };

  const device = $derived(page.url.pathname.startsWith("/devices/"));
  const role = $derived(
    UserRolesStringsNames[
      String($siteUser?.role) as keyof typeof UserRolesStringsNames
    ],
  );
  const needed = $derived(
    FOR[roleFor(page.url.searchParams.get("for") ?? "") ?? UserRoles.GUEST],
  );
  const reference = $derived(page.error?.reference);

  const problem = $derived.by((): Problem => {
    if (page.status === 404 && device)
      return {
        title: "That device isn't here",
        text: "Someone may have removed it, or the identity in the link is wrong.",
        actions: ["devices"],
      };
    if (page.status === 404 || page.status === 400)
      return {
        title: "This page isn't here",
        text: "The link may be old, or something in it was cut off.",
        actions: ["fleet", "devices"],
      };
    if (page.status === 403)
      return {
        title: "You can't open this page",
        text: needed ?? "It is for people with another role.",
        actions: ["fleet"],
      };
    if (page.status === 401)
      return {
        title: "Sign in first",
        text: "This page is for people with an account.",
        actions: ["signin"],
      };
    return BROKEN;
  });

  const copy = () =>
    copyToClipboard(reference ?? "", () => Toast.success(t("Copied"), 3000));
</script>

<svelte:head><title>{$_t(problem.title)} · Hyphen</title></svelte:head>

<div
  class="mx-auto grid min-h-[62vh] w-full max-w-[1360px] flex-1 content-center px-[max(20px,2vw)] py-14"
>
  <div class="grid max-w-[560px] gap-4">
    <h1>{$_t(problem.title)}</h1>
    <p>
      {$_t(problem.text)}
      {#if page.status === 403 && role}
        {$_t("Your role is {role}. An admin can change it.", {
          values: { role: $_t(role).toLowerCase() },
        })}
      {/if}
    </p>
    {#if problem === BROKEN && reference}
      <p class="font-mono text-[13px] text-muted">
        {$_t("Reference {reference}", { values: { reference } })}
      </p>
    {/if}
    <div class="mt-2 flex flex-wrap gap-2.5">
      {#if problem.actions.includes("signin")}
        <Button kind="main" href="/signin">{$_t("Sign in")}</Button>
      {/if}
      {#if problem.actions.includes("retry")}
        <Button kind="main" onclick={() => location.reload()}
          >{$_t("Try again")}</Button
        >
      {/if}
      {#if problem.actions.includes("reference") && reference}
        <Button onclick={copy}>{$_t("Copy the reference")}</Button>
      {/if}
      {#if problem.actions.includes("fleet")}
        <Button kind="main" href="/">{$_t("Go to the fleet")}</Button>
      {/if}
      {#if problem.actions.includes("devices")}
        <Button href="/devices"
          >{device ? $_t("See all devices") : $_t("Look through devices")}</Button
        >
      {/if}
    </div>
  </div>
</div>
